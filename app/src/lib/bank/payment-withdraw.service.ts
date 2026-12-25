import 'server-only';

import { randomUUID } from 'node:crypto';
import { concat, encodeFunctionData, keccak256, toBytes, type Hex } from 'viem';
import { z } from 'zod';
import {
  addressBook,
  CHAINS,
  getContractAddress,
  profitDistributorAddressFor,
  vaultAddressFor,
  vndTokenAbi,
  type ChainKey,
} from '@bidv/shared';
import { chainFamily } from '@/lib/chains/registry';
import { getLedger, normalizeEvmAddress, type ILedgerPort, type PaymentTransferEvidence } from '@/lib/ledger';
import { inputCarriesTag } from '@/lib/ledger/payment-tag';
import { assertCan, type Role } from '@/lib/rbac';
import { currentActorId, currentRole } from '@/lib/rbac/session';
import {
  getPaymentWithdrawStore,
  getStore,
  PAYMENT_WITHDRAW_NEGATIVE_STATUSES,
  UniqueConstraintError,
  type PaymentWithdrawRecord,
  type PaymentWithdrawStatus,
} from '@/lib/store';
import { authorize, toResult } from './authorize';
import { PAYOUT_NOT_WHITELISTED, payoutWalletFormatError } from './payout-wallet';
import { err, ok, type Result } from './result';
import { chainSchema } from './schemas';
import { assertSessionWallet } from './wallet-owner';

export const PENDING_TTL_MS = 30 * 60_000;
export const RESCAN_WINDOW_MS = 24 * 60 * 60_000;
export const RESCAN_LIMIT = 5;
const LIST_LIMIT = 50;

const OTP_PATTERN = /^\d{6}$/;
const TX_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;

export const PAYMENT_ACTIVE_MESSAGE = 'Ví đang có lệnh rút chưa xong; chờ hoặc huỷ lệnh đó.';
export const PAYMENT_ALREADY_SENT_MESSAGE = 'Lệnh đã được gửi tới ví; chờ kết quả hoặc huỷ.';
export const PAYMENT_BALANCE_MESSAGE = 'Số dư VNDB không đủ.';
const WALLET_REJECTED_REASON = 'Trình duyệt báo người dùng từ chối ký';

const walletSchema = z.string().trim().max(80);
const idSchema = z.string().min(1).max(80);

const createSchema = z.object({
  chain: chainSchema,
  wallet: walletSchema,
  toWallet: walletSchema,
  amount: z.string().trim().max(80),
  purpose: z.string().trim().min(1, 'Nhập mục đích rút.').max(200),
  note: z.string().trim().max(500).optional().default(''),
  otp: z.string().max(20),
  clientRequestId: z.string().uuid('Mã chống trùng phải là UUID.'),
});
const requestSchema = z.object({ chain: chainSchema, id: idSchema });
const submitSchema = z.object({ chain: chainSchema, id: idSchema, txHash: z.string().trim().max(80) });
const cancelSchema = z.object({ chain: chainSchema, id: idSchema, walletRejected: z.boolean().optional().default(false) });
const pageSchema = z.object({ chain: chainSchema, wallet: walletSchema });
const checkSchema = z.object({ chain: chainSchema, wallet: walletSchema, toWallet: walletSchema });

export interface PaymentWithdrawView {
  id: string;
  chain: ChainKey;
  fromWallet: string;
  toWallet: string;
  amount: string;
  purpose: string;
  note: string | null;
  status: PaymentWithdrawStatus;
  submittedTxHash: string | null;
  completedTxHash: string | null;
  reason: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface TxRequest {
  chainId: number;
  to: `0x${string}`;
  data: `0x${string}`;
  value: '0';
}

export interface PaymentWithdrawPageView {
  balance: string;
  requests: PaymentWithdrawView[];
}

const toView = (record: PaymentWithdrawRecord): PaymentWithdrawView => ({
  id: record.id,
  chain: record.chain,
  fromWallet: record.fromWallet,
  toWallet: record.toWallet,
  amount: record.amount,
  purpose: record.purpose,
  note: record.note,
  status: record.status,
  submittedTxHash: record.submittedTxHash,
  completedTxHash: record.completedTxHash,
  reason: record.reason,
  createdAt: record.createdAt,
  completedAt: record.completedAt,
});

const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

export function paymentTag(id: string): `0x${string}` {
  return keccak256(toBytes(id));
}

export function paymentTransferCalldata(request: { id: string; toWallet: string; amount: string }): `0x${string}` {
  return concat([
    encodeFunctionData({
      abi: vndTokenAbi,
      functionName: 'transfer',
      args: [request.toWallet as Hex, BigInt(request.amount)],
    }),
    paymentTag(request.id),
  ]);
}

export function paymentTargetError(input: {
  chain: ChainKey;
  fromWallet: string;
  toWallet: string;
  systemAddresses: readonly string[];
}): string | null {
  const formatError = payoutWalletFormatError({ chain: input.chain, wallet: input.toWallet });
  if (formatError) return formatError;
  const target = input.toWallet.toLowerCase();
  if (target === input.fromWallet.toLowerCase()) return 'Ví nhận phải khác ví gửi.';
  if (input.systemAddresses.some((address) => address.toLowerCase() === target)) {
    return 'Ví nhận là địa chỉ hệ thống (hợp đồng, vault, quỹ chia lợi nhuận hoặc ví SPV), không nhận tiền rút.';
  }
  return null;
}

export function matchesTransfer(
  request: { id: string; fromWallet: string; toWallet: string; amount: string },
  evidence: Pick<PaymentTransferEvidence, 'txFrom' | 'input' | 'transfers'>,
): boolean {
  if (!same(evidence.txFrom, request.fromWallet)) return false;
  if (!evidence.input || !inputCarriesTag(evidence.input, paymentTag(request.id))) return false;
  const amount = BigInt(request.amount);
  return evidence.transfers.some(
    (transfer) => same(transfer.from, request.fromWallet) && same(transfer.to, request.toWallet) && transfer.value === amount,
  );
}

async function systemAddresses(chain: ChainKey, ledger: ILedgerPort): Promise<string[]> {
  const contracts = Object.values(addressBook[chain]?.contracts ?? {});
  const spv = await ledger.spvWallet();
  return [...contracts, vaultAddressFor(chain), profitDistributorAddressFor(chain), spv]
    .filter((address): address is string => typeof address === 'string' && address !== '')
    .map((address) => address.toLowerCase());
}

function txRequestFor(record: PaymentWithdrawRecord): TxRequest {
  const chainId = CHAINS[record.chain].chainId;
  if (chainId === undefined) throw new Error(`Chain ${record.chain} không có chainId EVM.`);
  return {
    chainId,
    to: getContractAddress(record.chain, 'VNDToken') as `0x${string}`,
    data: paymentTransferCalldata(record),
    value: '0',
  };
}

function audit(role: Role, chain: ChainKey, outcome: 'SUCCESS' | 'FAILURE', detail: string, target: string | null = null) {
  return getStore().appendAudit({ actorRole: role, action: 'payment:withdraw', target, outcome, detail, chain });
}

const NOT_OWNER_MESSAGE = 'Không tìm thấy lệnh rút này trong các lệnh của bạn.';

async function ownRequest(role: Role, chain: ChainKey, id: string): Promise<PaymentWithdrawRecord | null> {
  const record = await getPaymentWithdrawStore().findById(id);
  if (!record || record.chain !== chain) return null;
  return record.actorId === (await currentActorId(role)) ? record : null;
}

const statusLabel: Record<PaymentWithdrawStatus, string> = {
  CREATED: 'Chờ gửi',
  SENDING: 'Chờ ký trong ví',
  SUBMITTED: 'Đã gửi, chờ xác nhận',
  COMPLETED: 'Hoàn tất',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã huỷ',
  EXPIRED: 'Hết hạn',
};

async function complete(record: PaymentWithdrawRecord, txHash: string, role: Role): Promise<PaymentWithdrawRecord> {
  const store = getPaymentWithdrawStore();
  try {
    const done = await store.transition({ id: record.id, from: record.status, to: 'COMPLETED', completedTxHash: txHash, reason: null });
    if (!done) return (await store.findById(record.id)) ?? record;
    await audit(role, record.chain, 'SUCCESS', `Lệnh rút VNDB ${record.id} hoàn tất: ${record.amount} VNDB tới ${record.toWallet}, tx ${txHash}.`, record.toWallet);
    return done;
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
    const reason = `Giao dịch ${txHash} đã gán cho một lệnh rút khác; giữ trạng thái hiện tại.`;
    await store.noteReason({ id: record.id, reason });
    return (await store.findById(record.id)) ?? record;
  }
}

async function move(
  record: PaymentWithdrawRecord,
  to: PaymentWithdrawStatus,
  reason: string,
  role: Role,
  outcome: 'SUCCESS' | 'FAILURE',
): Promise<PaymentWithdrawRecord> {
  const store = getPaymentWithdrawStore();
  const moved = await store.transition({ id: record.id, from: record.status, to, reason });
  if (!moved) return (await store.findById(record.id)) ?? record;
  await audit(role, record.chain, outcome, `Lệnh rút VNDB ${record.id} sang ${statusLabel[to]}: ${reason}`, record.toWallet);
  return moved;
}

async function scanByTag(ledger: ILedgerPort, record: PaymentWithdrawRecord): Promise<string | null> {
  const found = await ledger.findPaymentTransferByTag({
    from: record.fromWallet,
    to: record.toWallet,
    value: BigInt(record.amount),
    tag: paymentTag(record.id),
    fromBlock: BigInt(record.createdBlock ?? '0'),
  });
  if (!found) return null;
  const owner = await getPaymentWithdrawStore().findByCompletedTx(record.chain, found.txHash);
  if (owner && owner.id !== record.id) return null;
  return found.txHash;
}

const elapsedSince = (iso: string | null, now: number) => (iso === null ? 0 : now - Date.parse(iso));

async function reconcileOne(ledger: ILedgerPort, record: PaymentWithdrawRecord, role: Role): Promise<PaymentWithdrawRecord> {
  const now = Date.now();
  if (record.status === 'SENDING') {
    const txHash = await scanByTag(ledger, record);
    if (txHash) return complete(record, txHash, role);
    if (elapsedSince(record.sendingAt, now) > PENDING_TTL_MS) {
      return move(record, 'EXPIRED', 'Quá 30 phút từ lúc gửi tới ví, không thấy giao dịch của lệnh trên chuỗi.', role, 'FAILURE');
    }
    return record;
  }

  if (record.status === 'SUBMITTED' && record.submittedTxHash) {
    const evidence = await ledger.paymentTransferReceipt(record.submittedTxHash);
    if (evidence.status === 'CONFIRMED' && matchesTransfer(record, evidence)) {
      return complete(record, record.submittedTxHash, role);
    }
    if (evidence.status === 'PENDING') return record;
    if (evidence.status === 'UNKNOWN' && elapsedSince(record.submittedAt, now) <= PENDING_TTL_MS) return record;
    const txHash = await scanByTag(ledger, record);
    if (txHash) return complete(record, txHash, role);
    const reason =
      evidence.status === 'FAILED'
        ? `Giao dịch ${record.submittedTxHash} thất bại trên chuỗi.`
        : evidence.status === 'CONFIRMED'
          ? `Giao dịch ${record.submittedTxHash} không phải lần chuyển của lệnh này (sai người gửi, nhãn, ví nhận hoặc số lượng).`
          : `Quá 30 phút chuỗi không biết giao dịch ${record.submittedTxHash}.`;
    return move(record, 'FAILED', reason, role, 'FAILURE');
  }

  if (PAYMENT_WITHDRAW_NEGATIVE_STATUSES.includes(record.status) && record.sendingAt !== null) {
    const txHash = await scanByTag(ledger, record);
    if (txHash) return complete(record, txHash, role);
  }
  return record;
}

export async function checkPaymentWithdrawTarget(input: unknown): Promise<Result<{ toWallet: string }>> {
  const parsed = checkSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain } = parsed.data;
  const reject = (message: string) => err<{ toWallet: string }>('VALIDATION', message, { toWallet: [message] });
  try {
    assertCan(await currentRole(), 'payment:withdraw');
    const ledger = getLedger(chain);
    const fromWallet = normalizeEvmAddress(parsed.data.wallet);
    const targetError = paymentTargetError({
      chain,
      fromWallet,
      toWallet: parsed.data.toWallet,
      systemAddresses: await systemAddresses(chain, ledger),
    });
    if (targetError) return reject(targetError);
    const toWallet = normalizeEvmAddress(parsed.data.toWallet);
    if (!(await ledger.isWhitelisted(toWallet))) return reject(PAYOUT_NOT_WHITELISTED);
    return ok({ toWallet });
  } catch (error) {
    return toResult(error);
  }
}

export async function createPaymentWithdraw(input: unknown): Promise<Result<PaymentWithdrawView>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    delete (fieldErrors as Record<string, unknown>).otp;
    return err('VALIDATION', 'Dữ liệu lệnh rút không hợp lệ.', fieldErrors);
  }
  const { chain, purpose, clientRequestId } = parsed.data;
  const note = parsed.data.note === '' ? null : parsed.data.note;

  let role: Role;
  try {
    role = await authorize('payment:withdraw', parsed.data.wallet, chain);
  } catch (error) {
    return toResult(error);
  }

  if (!OTP_PATTERN.test(parsed.data.otp)) {
    return err('VALIDATION', 'Mã một lần phải đúng sáu chữ số.', { otp: ['Mã một lần phải đúng sáu chữ số.'] });
  }
  if (!/^\d+$/.test(parsed.data.amount) || BigInt(parsed.data.amount) <= 0n) {
    return err('VALIDATION', 'Số tiền rút là số nguyên VNDB lớn hơn 0.', { amount: ['Số tiền rút là số nguyên VNDB lớn hơn 0.'] });
  }
  const amount = BigInt(parsed.data.amount);

  try {
    await assertSessionWallet({ role, chain, wallet: parsed.data.wallet, audit: { action: 'payment:withdraw' } });
    const fromWallet = normalizeEvmAddress(parsed.data.wallet);
    const ledger = getLedger(chain);
    const store = getPaymentWithdrawStore();
    const fail = async (code: Parameters<typeof err>[0], message: string, fieldErrors?: Record<string, string[]>) => {
      await audit(role, chain, 'FAILURE', `Từ chối lệnh rút VNDB: ${message}`, parsed.data.toWallet);
      return err<PaymentWithdrawView>(code, message, fieldErrors);
    };

    const targetError = paymentTargetError({
      chain,
      fromWallet,
      toWallet: parsed.data.toWallet,
      systemAddresses: await systemAddresses(chain, ledger),
    });
    if (targetError) return await fail('VALIDATION', targetError, { toWallet: [targetError] });
    const toWallet = normalizeEvmAddress(parsed.data.toWallet);

    const intent = { toWallet, amount: amount.toString(), purpose, note };
    const repeated = await store.findByClientRequest({ chain, wallet: fromWallet, clientRequestId });
    if (repeated) return await repeatedResult(repeated, intent, fail);

    if (await store.findActive(chain, fromWallet)) return await fail('WITHDRAW_STATE', PAYMENT_ACTIVE_MESSAGE);

    if (!(await ledger.isWhitelisted(toWallet))) {
      return await fail('VALIDATION', PAYOUT_NOT_WHITELISTED, { toWallet: [PAYOUT_NOT_WHITELISTED] });
    }
    if ((await ledger.paymentBalanceOf(fromWallet)) < amount) {
      return await fail('VALIDATION', PAYMENT_BALANCE_MESSAGE, { amount: [PAYMENT_BALANCE_MESSAGE] });
    }

    const createdBlock = await ledger.latestBlockNumber();
    let created: PaymentWithdrawRecord;
    try {
      created = await store.create({
        id: randomUUID(),
        chain,
        clientRequestId,
        actorId: await currentActorId(role),
        fromWallet,
        toWallet,
        amount: amount.toString(),
        purpose,
        note,
        createdBlock: createdBlock.toString(),
      });
    } catch (error) {
      if (!(error instanceof UniqueConstraintError) || error.table !== 'PaymentWithdrawRequest') throw error;
      if (error.columns.includes('clientRequestId')) {
        const winner = await store.findByClientRequest({ chain, wallet: fromWallet, clientRequestId });
        if (winner) return await repeatedResult(winner, intent, fail);
      }
      return await fail('WITHDRAW_STATE', PAYMENT_ACTIVE_MESSAGE);
    }
    await audit(role, chain, 'SUCCESS', `Tạo lệnh rút VNDB ${created.id}: ${created.amount} VNDB từ ${fromWallet} tới ${toWallet}.`, toWallet);
    return ok(toView(created));
  } catch (error) {
    return toResult(error);
  }
}

async function repeatedResult(
  record: PaymentWithdrawRecord,
  intent: { toWallet: string; amount: string; purpose: string; note: string | null },
  fail: (code: 'WITHDRAW_STATE', message: string) => Promise<Result<PaymentWithdrawView>>,
): Promise<Result<PaymentWithdrawView>> {
  const unchanged =
    same(record.toWallet, intent.toWallet) &&
    record.amount === intent.amount &&
    record.purpose === intent.purpose &&
    record.note === intent.note;
  if (!unchanged) {
    return fail('WITHDRAW_STATE', `Mã chống trùng ${record.clientRequestId} đã dùng cho một lệnh rút có nội dung khác.`);
  }
  return ok(toView(record));
}

export async function beginPaymentSend(
  input: unknown,
): Promise<Result<PaymentWithdrawView & { txRequest: TxRequest | null }>> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain, id } = parsed.data;
  try {
    const role = await authorize('payment:withdraw', id, chain);
    const record = await ownRequest(role, chain, id);
    if (!record) return err('WITHDRAW_STATE', NOT_OWNER_MESSAGE);
    if (record.status === 'SENDING') return err('WITHDRAW_STATE', PAYMENT_ALREADY_SENT_MESSAGE);
    if (record.status !== 'CREATED') {
      return err('WITHDRAW_STATE', `Lệnh rút đang ở trạng thái "${statusLabel[record.status]}", không gửi được.`);
    }
    const ledger = getLedger(chain);
    const store = getPaymentWithdrawStore();

    const blocker = !(await ledger.isWhitelisted(record.toWallet))
      ? PAYOUT_NOT_WHITELISTED
      : (await ledger.paymentBalanceOf(record.fromWallet)) < BigInt(record.amount)
        ? PAYMENT_BALANCE_MESSAGE
        : null;
    if (blocker) {
      const cancelled = await move(record, 'CANCELLED', blocker, role, 'FAILURE');
      return ok({ ...toView(cancelled), txRequest: null });
    }

    const sending = await store.transition({ id, from: 'CREATED', to: 'SENDING' });
    if (!sending) return err('WITHDRAW_STATE', PAYMENT_ALREADY_SENT_MESSAGE);
    await audit(role, chain, 'SUCCESS', `Lệnh rút VNDB ${id} gửi tới ví để ký.`, record.toWallet);

    if (chainFamily(chain) === 'mock') {
      if (!ledger.mockTransferPayment) throw new Error('Ledger mock thiếu mockTransferPayment.');
      await ledger.mockTransferPayment(sending.fromWallet, sending.toWallet, BigInt(sending.amount), paymentTag(sending.id));
      const settled = await reconcileOne(ledger, sending, role);
      return ok({ ...toView(settled), txRequest: null });
    }
    return ok({ ...toView(sending), txRequest: txRequestFor(sending) });
  } catch (error) {
    return toResult(error);
  }
}

export async function submitPaymentWithdrawTx(input: unknown): Promise<Result<PaymentWithdrawView>> {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain, id, txHash } = parsed.data;
  if (!TX_HASH_PATTERN.test(txHash)) {
    return err('VALIDATION', 'Mã giao dịch phải là 0x + 64 ký tự hex.', { txHash: ['Mã giao dịch không hợp lệ.'] });
  }
  try {
    const role = await authorize('payment:withdraw', id, chain);
    const record = await ownRequest(role, chain, id);
    if (!record) return err('WITHDRAW_STATE', NOT_OWNER_MESSAGE);
    if (record.status === 'COMPLETED') return ok(toView(record));
    if (record.status !== 'SENDING') {
      return err('WITHDRAW_STATE', `Lệnh rút đang ở trạng thái "${statusLabel[record.status]}", không nhận mã giao dịch.`);
    }
    const ledger = getLedger(chain);
    const sender = await ledger.paymentTxSender(txHash);
    if (sender && !same(sender, record.fromWallet)) {
      await audit(role, chain, 'FAILURE', `Lệnh rút VNDB ${id}: mã ${txHash} do ví ${sender} gửi, không phải ví gửi của lệnh.`, record.toWallet);
      return err('WITHDRAW_STATE', `Giao dịch ${txHash} không do ví gửi của lệnh ký; không nhận.`);
    }
    const submitted = await getPaymentWithdrawStore().transition({ id, from: 'SENDING', to: 'SUBMITTED', submittedTxHash: txHash });
    if (!submitted) {
      const current = await getPaymentWithdrawStore().findById(id);
      if (current?.status === 'COMPLETED') return ok(toView(current));
      return err('WITHDRAW_STATE', 'Lệnh rút vừa đổi trạng thái; mở lại màn để xem kết quả.');
    }
    await audit(role, chain, 'SUCCESS', `Lệnh rút VNDB ${id}: trình duyệt báo mã ${txHash}.`, record.toWallet);
    return ok(toView(await reconcileOne(ledger, submitted, role)));
  } catch (error) {
    return toResult(error);
  }
}

export async function cancelPaymentWithdraw(input: unknown): Promise<Result<PaymentWithdrawView>> {
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain, id, walletRejected } = parsed.data;
  try {
    const role = await authorize('payment:withdraw', id, chain);
    const record = await ownRequest(role, chain, id);
    if (!record) return err('WITHDRAW_STATE', NOT_OWNER_MESSAGE);
    if (record.status === 'CREATED') {
      return ok(toView(await move(record, 'CANCELLED', 'Đã huỷ', role, 'SUCCESS')));
    }
    if (record.status !== 'SENDING') {
      return err('WITHDRAW_STATE', `Lệnh rút đang ở trạng thái "${statusLabel[record.status]}", không huỷ được.`);
    }
    const ledger = getLedger(chain);
    const txHash = await scanByTag(ledger, record);
    if (txHash) return ok(toView(await complete(record, txHash, role)));
    const reason = walletRejected ? WALLET_REJECTED_REASON : 'Đã huỷ';
    return ok(toView(await move(record, 'CANCELLED', reason, role, 'SUCCESS')));
  } catch (error) {
    return toResult(error);
  }
}

export async function getPaymentWithdrawPage(input: unknown): Promise<Result<PaymentWithdrawPageView>> {
  const parsed = pageSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain } = parsed.data;
  try {
    const role = await currentRole();
    assertCan(role, 'payment:withdraw');
    await assertSessionWallet({ role, chain, wallet: parsed.data.wallet, audit: { action: 'payment:withdraw' } });
    const wallet = normalizeEvmAddress(parsed.data.wallet);
    const ledger = getLedger(chain);
    const store = getPaymentWithdrawStore();

    const active = await store.findActive(chain, wallet);
    const rescan = await store.listByWallet(chain, wallet, {
      statuses: PAYMENT_WITHDRAW_NEGATIVE_STATUSES,
      since: new Date(Date.now() - RESCAN_WINDOW_MS),
      sentOnly: true,
      limit: RESCAN_LIMIT,
    });
    for (const record of [...(active ? [active] : []), ...rescan]) await reconcileOne(ledger, record, role);

    const [balance, requests] = await Promise.all([
      ledger.paymentBalanceOf(wallet),
      store.listByWallet(chain, wallet, { limit: LIST_LIMIT }),
    ]);
    return ok({ balance: balance.toString(), requests: requests.map(toView) });
  } catch (error) {
    return toResult(error);
  }
}
