import 'server-only';

import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { ChainKey } from '@bidv/shared';
import {
  getLedger,
  LedgerError,
  normalizeEvmAddress,
  receiptTimeoutFor,
  type ILedgerPort,
  type VaultWithdrawal,
} from '@/lib/ledger';
import { can, ForbiddenError, type Action, type Role } from '@/lib/rbac';
import { currentActorId } from '@/lib/rbac/session';
import {
  getStore,
  getVaultStore,
  UniqueConstraintError,
  type WithdrawRequestRecord,
  type WithdrawStatus,
} from '@/lib/store';
import { authorize, toResult } from './authorize';
import { signerAddressOrNull } from './issuance.service';
import { PAYOUT_NOT_WHITELISTED, payoutWalletFormatError, payoutWalletVaultError } from './payout-wallet';
import { err, ok, type Result } from './result';
import { chainSchema } from './schemas';

const OTP_PATTERN = /^\d{6}$/;
const TX_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;

const createWithdrawSchema = z.object({
  chain: chainSchema,
  amount: z.string().trim().max(80),
  purpose: z.string().trim().min(1, 'Nhập mục đích rút.').max(200),
  note: z.string().trim().max(500).optional().default(''),
  otp: z.string().max(20),
  clientRequestId: z.string().uuid('Mã chống trùng phải là UUID.'),
  payoutWallet: z.string().trim().max(80),
});

const continueSchema = z.object({
  chain: chainSchema,
  id: z.string().min(1).max(80),
  otp: z.string().max(20),
});

const cancelSchema = z.object({ chain: chainSchema, id: z.string().min(1).max(80) });

const chainOnlySchema = z.object({ chain: chainSchema });

const resolveSchema = z.object({
  chain: chainSchema,
  id: z.string().min(1).max(80),
  outcome: z.enum(['COMPLETED', 'FAILED']),
  txHash: z.string().trim().max(80).optional(),
  reason: z.string().trim().max(500).optional(),
});

export interface WithdrawRequestView {
  id: string;
  chain: ChainKey;
  amount: string;
  purpose: string;
  note: string | null;
  payoutWallet: string;
  status: WithdrawStatus;
  txHash: string | null;
  payoutTxHash: string | null;
  reason: string | null;
  createdBy: string;
  createdAt: string;
  completedAt: string | null;
}

export interface WithdrawCandidateView {
  txHash: string;
  blockNumber: string;
  to: string;
  amount: string;
  operator: string;
}

export interface WithdrawReviewView extends WithdrawRequestView {
  candidates: WithdrawCandidateView[];
}

const toView = (record: WithdrawRequestRecord): WithdrawRequestView => ({
  id: record.id,
  chain: record.chain,
  amount: record.amount,
  purpose: record.purpose,
  note: record.note,
  payoutWallet: record.payoutWallet,
  status: record.status,
  txHash: record.txHash,
  payoutTxHash: record.payoutTxHash,
  reason: record.reason,
  createdBy: record.createdBy,
  createdAt: record.createdAt,
  completedAt: record.completedAt,
});

const sameAddress = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

const matchesRequest = (request: WithdrawRequestRecord, event: VaultWithdrawal) =>
  sameAddress(event.to, request.payoutWallet) && event.amount === BigInt(request.amount);

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

function anyOf(actions: readonly Action[]) {
  return (role: Role, action: Action) => {
    if (!actions.some((candidate) => can(role, candidate))) throw new ForbiddenError(role, action);
  };
}

function audit(
  role: Role,
  action: Action,
  chain: ChainKey,
  outcome: 'SUCCESS' | 'FAILURE',
  detail: string,
  target: string | null = null,
) {
  return getStore().appendAudit({ actorRole: role, action, target, outcome, detail, chain });
}

function auditPayout(role: Role, chain: ChainKey, outcome: 'SUCCESS' | 'FAILURE', detail: string, target: string) {
  return getStore().appendAudit({ actorRole: role, action: 'vault:payout:set', target, outcome, detail, chain });
}

const releaseLock = (request: Pick<WithdrawRequestRecord, 'chain' | 'id'>) =>
  getVaultStore().releaseOperationLock({ chain: request.chain, refId: request.id });

export async function createWithdrawRequest(input: unknown): Promise<Result<WithdrawRequestView>> {
  const parsed = createWithdrawSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    delete (fieldErrors as Record<string, unknown>).otp;
    return err('VALIDATION', 'Dữ liệu lệnh rút không hợp lệ.', fieldErrors);
  }
  const { chain, purpose, clientRequestId } = parsed.data;
  const note = parsed.data.note === '' ? null : parsed.data.note;

  let role: Role;
  try {
    role = await authorize('vault:withdraw', null, chain);
  } catch (error) {
    return toResult(error);
  }
  const fail = async (code: Parameters<typeof err>[0], message: string, fieldErrors?: Record<string, string[]>) => {
    await audit(role, 'vault:withdraw', chain, 'FAILURE', `Từ chối trước khi gửi: ${message}`);
    return err<WithdrawRequestView>(code, message, fieldErrors);
  };

  if (!OTP_PATTERN.test(parsed.data.otp)) {
    return fail('VALIDATION', 'Mã một lần phải đúng sáu chữ số.', { otp: ['Mã một lần phải đúng sáu chữ số.'] });
  }
  if (!/^\d+$/.test(parsed.data.amount) || BigInt(parsed.data.amount) <= 0n) {
    return fail('VALIDATION', 'Số tiền rút là số nguyên VNDB lớn hơn 0.', {
      amount: ['Số tiền rút là số nguyên VNDB lớn hơn 0.'],
    });
  }
  const amount = BigInt(parsed.data.amount);
  const formatError = payoutWalletFormatError({ chain, wallet: parsed.data.payoutWallet });
  if (formatError) return fail('VALIDATION', formatError, { payoutWallet: [formatError] });
  const payoutWallet = normalizeEvmAddress(parsed.data.payoutWallet);
  const actor = await currentActorId(role);
  const vaultStore = getVaultStore();

  const repeated = await vaultStore.findWithdrawByClientRequest({ chain, clientRequestId });
  if (repeated) return repeatedResult(repeated, { amount, purpose, note, actor, payoutWallet });

  const id = randomUUID();
  const lock = await vaultStore.acquireOperationLock({ chain, kind: 'WITHDRAW', refId: id, actor });
  if (!lock) {
    const held = await vaultStore.findOperationLock(chain);
    return fail(
      'VAULT_BUSY',
      `Vault đang có thao tác khác (${held?.kind === 'CONFIG' ? 'đang lưu cấu hình khoá' : held?.kind === 'RECALL' ? 'đang đóng băng hoặc thu hồi token' : 'đã có lệnh rút đang dở'}); thử lại sau.`,
    );
  }

  let created: WithdrawRequestRecord | null = null;
  try {
    const ledger = getLedger(chain);
    const status = await ledger.vaultStatus();
    if (!status) return await fail('VALIDATION', `Chain "${chain}" không có vault thanh toán SPV để rút.`);
    const vaultError = payoutWalletVaultError({ wallet: payoutWallet, vault: status.address });
    if (vaultError) return await fail('VALIDATION', vaultError, { payoutWallet: [vaultError] });
    if (status.withdrawalsPaused) return await fail('WITHDRAW_STATE', 'Vault đang tạm dừng rút.');
    if (amount > status.withdrawable) {
      return await fail('VALIDATION', `Số tiền rút ${amount} VNDB vượt phần được rút ${status.withdrawable} VNDB.`, {
        amount: [`Tối đa ${status.withdrawable} VNDB.`],
      });
    }
    if (!(await ledger.isWhitelisted(payoutWallet))) {
      return await fail('VALIDATION', PAYOUT_NOT_WHITELISTED, { payoutWallet: [PAYOUT_NOT_WHITELISTED] });
    }

    const claimedBlock = await ledger.latestBlockNumber();
    try {
      created = await vaultStore.createWithdrawRequest({
        id,
        chain,
        clientRequestId,
        amount: amount.toString(),
        purpose,
        note,
        payoutWallet,
        claimedBlock: claimedBlock.toString(),
        createdBy: actor,
        status: sameAddress(status.payoutWallet, payoutWallet) ? 'SENDING' : 'PAYOUT_SENDING',
      });
    } catch (error) {
      if (!(error instanceof UniqueConstraintError) || error.table !== 'WithdrawRequest') throw error;
      if (error.columns.join('|') === 'chain|clientRequestId') {
        const winner = await vaultStore.findWithdrawByClientRequest({ chain, clientRequestId });
        if (winner) return repeatedResult(winner, { amount, purpose, note, actor, payoutWallet });
      }
      return await fail('VAULT_BUSY', 'Chain đã có lệnh rút đang dở; chờ lệnh đó kết thúc.');
    }

    if (created.status === 'PAYOUT_SENDING') {
      const payout = await sendPayoutChange(ledger, created, role, { previous: status.payoutWallet, vault: status.address });
      if (!payout.ok) return payout.result;
      return await sendWithdraw(ledger, payout.record, role);
    }
    return await sendWithdraw(ledger, created, role);
  } catch (error) {
    return toResult(error);
  } finally {
    if (!created) await vaultStore.releaseOperationLock({ chain, refId: id });
  }
}

function repeatedResult(
  record: WithdrawRequestRecord,
  intent: { amount: bigint; purpose: string; note: string | null; actor: string; payoutWallet: string },
): Result<WithdrawRequestView> {
  const same =
    record.amount === intent.amount.toString() &&
    record.purpose === intent.purpose &&
    record.note === intent.note &&
    record.createdBy === intent.actor &&
    sameAddress(record.payoutWallet, intent.payoutWallet);
  if (!same) {
    return err('WITHDRAW_STATE', `Mã chống trùng ${record.clientRequestId} đã dùng cho một lệnh rút có nội dung khác.`);
  }
  return ok(toView(record));
}

type PayoutStep = { ok: true; record: WithdrawRequestRecord } | { ok: false; result: Result<WithdrawRequestView> };

async function sendPayoutChange(
  ledger: ILedgerPort,
  request: WithdrawRequestRecord,
  role: Role,
  vaultState: { previous: string | null; vault: string },
): Promise<PayoutStep> {
  const { chain } = request;
  const vaultStore = getVaultStore();
  const store = getStore();
  const change = `ví nhận ${vaultState.previous ?? '(chưa đặt)'} sang ${request.payoutWallet}`;

  let payoutTxHash: string;
  try {
    payoutTxHash = (await ledger.setVaultPayoutWallet(request.payoutWallet)).txHash;
  } catch (error) {
    if (error instanceof LedgerError && error.reverted) {
      await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENDING', to: 'FAILED', reason: error.message });
      await releaseLock(request);
      await auditPayout(role, chain, 'FAILURE', `Lệnh rút ${request.id}: đặt ${change} thất bại trước khi gửi: ${error.message}`, request.payoutWallet);
      return { ok: false, result: err('LEDGER', error.message) };
    }
    await auditPayout(role, chain, 'FAILURE', `Lệnh rút ${request.id}: chưa rõ đã gửi đặt ${change}: ${errorMessage(error)}`, request.payoutWallet);
    return {
      ok: false,
      result: err('LEDGER', 'Chưa rõ giao dịch đặt ví nhận đã lên chuỗi hay chưa; lệnh giữ để đối soát. Chưa rút tiền.'),
    };
  }

  const sent = await vaultStore.transitionWithdrawRequest({
    id: request.id,
    from: 'PAYOUT_SENDING',
    to: 'PAYOUT_SENT',
    payoutTxHash,
  });
  if (!sent) throw new Error(`Lệnh rút ${request.id} không còn ở trạng thái đang đặt ví nhận.`);
  const txn = await store.saveTxn({
    chain,
    operation: 'vault:setPayoutWallet',
    txHash: payoutTxHash,
    status: 'PENDING',
    fromWallet: null,
    toWallet: vaultState.vault,
    amount: null,
    reason: null,
    actorRole: role,
    actorAddress: await signerAddressOrNull(chain),
  });

  const receipt = await ledger.waitReceipt(payoutTxHash, receiptTimeoutFor(chain));
  if (receipt.status === 'PENDING') {
    await auditPayout(role, chain, 'SUCCESS', `Lệnh rút ${request.id}: đã gửi đặt ${change}, tx ${payoutTxHash}; chưa có biên nhận.`, request.payoutWallet);
    return { ok: false, result: ok(toView(sent)) };
  }
  await store.updateTxnStatus(txn.id, receipt.status, receipt.reason);
  if (receipt.status === 'FAILED') {
    const reason = `Giao dịch đặt ví nhận ${payoutTxHash} thất bại${receipt.reason ? `: ${receipt.reason}` : ''}. Chưa rút tiền.`;
    await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENT', to: 'FAILED', reason });
    await releaseLock(request);
    await auditPayout(role, chain, 'FAILURE', `Lệnh rút ${request.id}: ${reason}`, request.payoutWallet);
    return { ok: false, result: err('LEDGER', reason) };
  }
  const after = await ledger.vaultStatus();
  if (!sameAddress(after?.payoutWallet, request.payoutWallet)) {
    const reason = `Đặt ví nhận ${payoutTxHash} đã xác nhận nhưng ví trên vault là ${after?.payoutWallet ?? '(chưa đặt)'}, khác ví của lệnh. Chưa rút tiền; Kiểm soát viên xem xét.`;
    const review = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENT', to: 'PAYOUT_REVIEW', reason });
    await auditPayout(role, chain, 'FAILURE', `Lệnh rút ${request.id}: ${reason}`, request.payoutWallet);
    return { ok: false, result: err('WITHDRAW_STATE', reason, review ? undefined : { id: [request.id] }) };
  }
  const ready = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENT', to: 'SENDING' });
  if (!ready) throw new Error(`Lệnh rút ${request.id} không còn ở trạng thái đã gửi đặt ví nhận.`);
  await auditPayout(role, chain, 'SUCCESS', `Lệnh rút ${request.id}: đã đặt ${change}, tx ${payoutTxHash}.`, request.payoutWallet);
  return { ok: true, record: ready };
}

async function sendWithdraw(
  ledger: ILedgerPort,
  request: WithdrawRequestRecord,
  role: Role,
): Promise<Result<WithdrawRequestView>> {
  const { chain } = request;
  const vaultStore = getVaultStore();
  const store = getStore();
  const amount = BigInt(request.amount);

  const current = await ledger.vaultStatus();
  if (!sameAddress(current?.payoutWallet, request.payoutWallet)) {
    const reason = 'Ví nhận trên vault khác ví của lệnh; không gửi rút.';
    const failed = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'SENDING', to: 'FAILED', reason });
    await releaseLock(request);
    await audit(role, 'vault:withdraw', chain, 'FAILURE', `Lệnh rút ${request.id} ${amount} VNDB: ${reason}`, request.payoutWallet);
    return err('WITHDRAW_STATE', reason, failed ? undefined : { id: [request.id] });
  }

  let txHash: string;
  try {
    txHash = (await ledger.withdrawFromVault(amount)).txHash;
  } catch (error) {
    if (error instanceof LedgerError && error.reverted) {
      const failed = await vaultStore.transitionWithdrawRequest({
        id: request.id,
        from: 'SENDING',
        to: 'FAILED',
        reason: error.message,
      });
      await releaseLock(request);
      await audit(role, 'vault:withdraw', chain, 'FAILURE', `Lệnh rút ${request.id} ${amount} VNDB thất bại trước khi gửi: ${error.message}`, request.payoutWallet);
      return err('LEDGER', error.message, failed ? undefined : { id: [request.id] });
    }
    await audit(role, 'vault:withdraw', chain, 'FAILURE', `Lệnh rút ${request.id} chưa rõ đã gửi: ${errorMessage(error)}`, request.payoutWallet);
    return err('LEDGER', `Chưa rõ giao dịch rút đã lên chuỗi hay chưa: ${errorMessage(error)} Lệnh giữ ở trạng thái đang gửi để đối soát.`);
  }

  const sent = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'SENDING', to: 'SENT', txHash });
  if (!sent) throw new Error(`Lệnh rút ${request.id} không còn ở trạng thái đang gửi.`);
  const txn = await store.saveTxn({
    chain,
    operation: 'vault:withdraw',
    txHash,
    status: 'PENDING',
    fromWallet: null,
    toWallet: request.payoutWallet,
    amount: request.amount,
    reason: null,
    actorRole: role,
    actorAddress: await signerAddressOrNull(chain),
  });

  const receipt = await ledger.waitReceipt(txHash, receiptTimeoutFor(chain));
  if (receipt.status === 'PENDING') {
    await audit(role, 'vault:withdraw', chain, 'SUCCESS', `Đã gửi lệnh rút ${request.id} ${amount} VNDB, tx ${txHash}; chưa có biên nhận.`, request.payoutWallet);
    return ok(toView(sent));
  }
  await store.updateTxnStatus(txn.id, receipt.status, receipt.reason);
  const settled = await settleSent(ledger, sent, role);
  return ok(toView(settled ?? sent));
}

async function settleSent(
  ledger: ILedgerPort,
  request: WithdrawRequestRecord,
  role: Role,
): Promise<WithdrawRequestRecord | null> {
  const txHash = request.txHash!;
  const receipt = await ledger.vaultWithdrawalReceipt(txHash);
  if (!receipt) return null;
  const vaultStore = getVaultStore();
  const amount = request.amount;
  if (receipt.status === 'FAILED') {
    const failed = await vaultStore.transitionWithdrawRequest({
      id: request.id,
      from: 'SENT',
      to: 'FAILED',
      reason: `Giao dịch ${txHash} bị revert trên chuỗi.`,
    });
    if (failed) {
      await releaseLock(request);
      await audit(role, 'vault:withdraw', request.chain, 'FAILURE', `Lệnh rút ${request.id} ${amount} VNDB bị revert, tx ${txHash}.`, request.payoutWallet);
    }
    return failed;
  }
  if (receipt.withdrawals.some((event) => matchesRequest(request, event))) {
    const completed = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'SENT', to: 'COMPLETED' });
    if (completed) {
      await releaseLock(request);
      await audit(role, 'vault:withdraw', request.chain, 'SUCCESS', `Lệnh rút ${request.id} hoàn tất: ${amount} VNDB tới ${request.payoutWallet}, tx ${txHash}.`, request.payoutWallet);
    }
    return completed;
  }
  const review = await vaultStore.transitionWithdrawRequest({
    id: request.id,
    from: 'SENT',
    to: 'NEEDS_REVIEW',
    reason: `Biên nhận ${txHash} thành công nhưng không có sự kiện Withdrawn tới ${request.payoutWallet} đúng ${amount} VNDB.`,
  });
  if (review) {
    await audit(role, 'vault:withdraw', request.chain, 'FAILURE', `Lệnh rút ${request.id} chuyển người xem: ${review.reason}`, request.payoutWallet);
  }
  return review;
}

async function candidatesFor(ledger: ILedgerPort, request: WithdrawRequestRecord): Promise<VaultWithdrawal[]> {
  const operator = await signerAddressOrNull(request.chain);
  const events = await ledger.findVaultWithdrawals({
    fromBlock: BigInt(request.claimedBlock ?? '0'),
    to: request.payoutWallet,
    amount: BigInt(request.amount),
  });
  return events.filter((event) => operator === null || sameAddress(event.operator, operator));
}

const toCandidate = (event: VaultWithdrawal): WithdrawCandidateView => ({
  txHash: event.txHash,
  blockNumber: event.blockNumber.toString(),
  to: event.to,
  amount: event.amount.toString(),
  operator: event.operator,
});

export interface ReconcileWithdrawView {
  requests: WithdrawRequestView[];
}

export async function reconcileWithdrawRequests(input: unknown): Promise<Result<ReconcileWithdrawView>> {
  const parsed = chainOnlySchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Chain không hợp lệ.');
  const { chain } = parsed.data;
  try {
    const role = await authorize('vault:read', null, chain, anyOf(['vault:read', 'vault:withdraw']));
    const vaultStore = getVaultStore();
    const ledger = getLedger(chain);
    const open = await vaultStore.listWithdrawRequests({
      chain,
      statuses: ['PAYOUT_SENDING', 'PAYOUT_SENT', 'SENDING', 'SENT'],
      limit: 20,
    });
    const staleBefore = Date.now() - receiptTimeoutFor(chain);
    for (const request of open) {
      const stale = Date.parse(request.updatedAt) < staleBefore;
      if (request.status === 'PAYOUT_SENT' && request.payoutTxHash) {
        await reconcilePayoutSent(ledger, request, role, stale);
        continue;
      }
      if (request.status === 'PAYOUT_SENDING' && stale) {
        const reason =
          'Mất mã giao dịch đặt ví nhận sau khi gửi; chưa rút tiền. Kiểm soát viên đánh dấu thất bại khi ví ký ngân hàng không còn giao dịch đang chờ.';
        const moved = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENDING', to: 'PAYOUT_REVIEW', reason });
        if (moved) await auditPayout(role, chain, 'FAILURE', `Lệnh rút ${request.id} chuyển người xem: ${reason}`, request.payoutWallet);
        continue;
      }
      if (request.status === 'SENT' && request.txHash) {
        await settleSent(ledger, request, role);
        continue;
      }
      if (request.status === 'SENDING' && Date.parse(request.updatedAt) < staleBefore) {
        const candidates = await candidatesFor(ledger, request);
        const reason =
          'Mất mã giao dịch sau khi gửi; ' +
          (candidates.length === 0
            ? 'chưa thấy sự kiện Withdrawn ứng viên nào.'
            : `${candidates.length} sự kiện Withdrawn ứng viên: ${candidates.map((event) => event.txHash).join(', ')}.`) +
          ' Kiểm soát viên xác nhận bằng mã giao dịch đúng hoặc đánh dấu thất bại.';
        const moved = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'SENDING', to: 'NEEDS_REVIEW', reason });
        if (moved) await audit(role, 'vault:reconcile', chain, 'FAILURE', `Lệnh rút ${request.id} chuyển người xem: ${reason}`, request.payoutWallet);
      }
    }
    const after = await Promise.all(open.map((request) => vaultStore.findWithdrawRequest(request.id)));
    return ok({ requests: after.filter((row): row is WithdrawRequestRecord => row !== null).map(toView) });
  } catch (error) {
    return toResult(error);
  }
}

async function reconcilePayoutSent(
  ledger: ILedgerPort,
  request: WithdrawRequestRecord,
  role: Role,
  stale: boolean,
): Promise<void> {
  const vaultStore = getVaultStore();
  const { chain } = request;
  const txHash = request.payoutTxHash!;
  const outcome = await ledger.txReceiptStatus(txHash);
  if (outcome === 'PENDING' || (outcome === 'UNKNOWN' && !stale)) return;
  if (outcome === 'FAILED') {
    const reason = `Giao dịch đặt ví nhận ${txHash} thất bại. Chưa rút tiền.`;
    const failed = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENT', to: 'FAILED', reason });
    if (failed) {
      await releaseLock(request);
      await auditPayout(role, chain, 'FAILURE', `Lệnh rút ${request.id}: ${reason}`, request.payoutWallet);
    }
    return;
  }
  if (outcome === 'UNKNOWN') {
    const reason = `Không thấy giao dịch đặt ví nhận ${txHash} trên chuỗi sau thời gian chờ biên nhận (bị rơi hoặc bị thay). Chưa rút tiền.`;
    const moved = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENT', to: 'PAYOUT_REVIEW', reason });
    if (moved) await auditPayout(role, chain, 'FAILURE', `Lệnh rút ${request.id} chuyển người xem: ${reason}`, request.payoutWallet);
    return;
  }
  const status = await ledger.vaultStatus();
  if (sameAddress(status?.payoutWallet, request.payoutWallet)) {
    const ready = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENT', to: 'PAYOUT_SET' });
    if (ready) await auditPayout(role, chain, 'SUCCESS', `Lệnh rút ${request.id}: đặt ví nhận ${txHash} đã xác nhận; chờ Người bán gửi rút.`, request.payoutWallet);
    return;
  }
  const reason = `Đặt ví nhận ${txHash} đã xác nhận nhưng ví trên vault là ${status?.payoutWallet ?? '(chưa đặt)'}, khác ví của lệnh. Chưa rút tiền.`;
  const moved = await vaultStore.transitionWithdrawRequest({ id: request.id, from: 'PAYOUT_SENT', to: 'PAYOUT_REVIEW', reason });
  if (moved) await auditPayout(role, chain, 'FAILURE', `Lệnh rút ${request.id} chuyển người xem: ${reason}`, request.payoutWallet);
}

export async function continueWithdrawRequest(input: unknown): Promise<Result<WithdrawRequestView>> {
  const parsed = continueSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    delete (fieldErrors as Record<string, unknown>).otp;
    return err('VALIDATION', 'Dữ liệu gửi rút không hợp lệ.', fieldErrors);
  }
  const { chain, id } = parsed.data;
  try {
    const role = await authorize('vault:withdraw', id, chain);
    if (!OTP_PATTERN.test(parsed.data.otp)) {
      await audit(role, 'vault:withdraw', chain, 'FAILURE', `Từ chối gửi rút lệnh ${id}: mã một lần sai dạng.`);
      return err('VALIDATION', 'Mã một lần phải đúng sáu chữ số.', { otp: ['Mã một lần phải đúng sáu chữ số.'] });
    }
    const vaultStore = getVaultStore();
    const request = await vaultStore.findWithdrawRequest(id);
    const actor = await currentActorId(role);
    if (!request || request.chain !== chain || request.createdBy !== actor) {
      return err('WITHDRAW_STATE', `Không có lệnh rút ${id} của bạn trên chain "${chain}".`);
    }
    if (request.status !== 'PAYOUT_SET') {
      return err('WITHDRAW_STATE', `Lệnh rút ${id} đang ở ${request.status}, không phải trạng thái chờ gửi rút.`);
    }
    const ledger = getLedger(chain);
    const status = await ledger.vaultStatus();
    const amount = BigInt(request.amount);
    const blocker = !status
      ? `Chain "${chain}" không có vault thanh toán SPV để rút.`
      : !sameAddress(status.payoutWallet, request.payoutWallet)
        ? 'Ví nhận trên vault khác ví của lệnh; không gửi rút.'
        : status.withdrawalsPaused
          ? 'Vault đang tạm dừng rút.'
          : amount > status.withdrawable
            ? `Số tiền rút ${amount} VNDB vượt phần được rút ${status.withdrawable} VNDB.`
            : null;
    if (blocker) {
      const failed = await vaultStore.transitionWithdrawRequest({ id, from: 'PAYOUT_SET', to: 'FAILED', reason: blocker });
      if (!failed) return err('WITHDRAW_STATE', `Lệnh rút ${id} vừa được xử lý ở nơi khác.`);
      await releaseLock(request);
      await audit(role, 'vault:withdraw', chain, 'FAILURE', `Lệnh rút ${id} không gửi rút: ${blocker}`, request.payoutWallet);
      return err('WITHDRAW_STATE', blocker);
    }
    const sending = await vaultStore.transitionWithdrawRequest({ id, from: 'PAYOUT_SET', to: 'SENDING' });
    if (!sending) return err('WITHDRAW_STATE', `Lệnh rút ${id} vừa được xử lý ở nơi khác.`);
    return await sendWithdraw(ledger, sending, role);
  } catch (error) {
    return toResult(error);
  }
}

export async function cancelWithdrawRequest(input: unknown): Promise<Result<WithdrawRequestView>> {
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu huỷ lệnh không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain, id } = parsed.data;
  try {
    const role = await authorize('vault:withdraw', id, chain, anyOf(['vault:withdraw', 'vault:reconcile']));
    const vaultStore = getVaultStore();
    const request = await vaultStore.findWithdrawRequest(id);
    const mayCancel =
      !!request && request.chain === chain && (can(role, 'vault:reconcile') || request.createdBy === (await currentActorId(role)));
    if (!request || !mayCancel) return err('WITHDRAW_STATE', `Không có lệnh rút ${id} được phép huỷ trên chain "${chain}".`);
    if (request.status !== 'PAYOUT_SET') {
      return err('WITHDRAW_STATE', `Lệnh rút ${id} đang ở ${request.status}; chỉ huỷ được lệnh đã đặt ví nhận và chờ gửi rút.`);
    }
    const cancelled = await vaultStore.transitionWithdrawRequest({ id, from: 'PAYOUT_SET', to: 'FAILED', reason: 'Đã huỷ' });
    if (!cancelled) return err('WITHDRAW_STATE', `Lệnh rút ${id} vừa được xử lý ở nơi khác.`);
    await releaseLock(request);
    await audit(role, 'vault:withdraw', chain, 'SUCCESS', `Lệnh rút ${id} đã huỷ trước khi gửi rút.`, request.payoutWallet);
    return ok(toView(cancelled));
  } catch (error) {
    return toResult(error);
  }
}

export async function resolveWithdrawRequest(input: unknown): Promise<Result<WithdrawRequestView>> {
  const parsed = resolveSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu xử lý không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain, id, outcome } = parsed.data;
  const txHash = parsed.data.txHash || undefined;
  const reason = parsed.data.reason || undefined;
  try {
    const role = await authorize('vault:reconcile', id, chain);
    const vaultStore = getVaultStore();
    const request = await vaultStore.findWithdrawRequest(id);
    if (!request || request.chain !== chain) return err('WITHDRAW_STATE', `Không có lệnh rút ${id} trên chain "${chain}".`);

    if (request.status === outcome && (outcome === 'FAILED' || request.txHash === txHash)) return ok(toView(request));
    if (request.status === 'PAYOUT_REVIEW') return await resolvePayoutReview(request, outcome, reason, role);
    if (request.status !== 'NEEDS_REVIEW') {
      return err('WITHDRAW_STATE', `Lệnh rút ${id} đang ở ${request.status}, không phải trạng thái cần xem xét.`);
    }

    if (outcome === 'FAILED') {
      if (!reason) return err('VALIDATION', 'Đánh dấu thất bại cần lý do.', { reason: ['Nhập lý do.'] });
      const failed = await vaultStore.transitionWithdrawRequest({ id, from: 'NEEDS_REVIEW', to: 'FAILED', reason });
      if (!failed) return err('WITHDRAW_STATE', `Lệnh rút ${id} vừa được xử lý ở nơi khác.`);
      await releaseLock(request);
      await audit(role, 'vault:reconcile', chain, 'SUCCESS', `Lệnh rút ${id} đánh dấu thất bại: ${reason}`, request.payoutWallet);
      return ok(toView(failed));
    }

    if (!txHash || !TX_HASH_PATTERN.test(txHash)) {
      return err('VALIDATION', 'Xác nhận hoàn tất cần mã giao dịch dạng 0x + 64 ký tự hex.', { txHash: ['Mã giao dịch không hợp lệ.'] });
    }
    const owner = await vaultStore.findWithdrawByTxHash(txHash);
    if (owner && owner.id !== id) {
      return err('WITHDRAW_STATE', `Mã giao dịch ${txHash} đã gán cho lệnh rút ${owner.id}.`);
    }
    const ledger = getLedger(chain);
    const receipt = await ledger.vaultWithdrawalReceipt(txHash);
    if (!receipt || receipt.status !== 'CONFIRMED' || !receipt.withdrawals.some((event) => matchesRequest(request, event))) {
      await audit(role, 'vault:reconcile', chain, 'FAILURE', `Từ chối xác nhận lệnh rút ${id} bằng ${txHash}: biên nhận không thành công hoặc không có Withdrawn khớp.`, request.payoutWallet);
      return err(
        'WITHDRAW_STATE',
        `Giao dịch ${txHash} không phải lần rút ${request.amount} VNDB tới ${request.payoutWallet} thành công trên chuỗi.`,
      );
    }
    let completed: WithdrawRequestRecord | null;
    try {
      completed = await vaultStore.transitionWithdrawRequest({ id, from: 'NEEDS_REVIEW', to: 'COMPLETED', txHash, reason: null });
    } catch (error) {
      if (error instanceof UniqueConstraintError) return err('WITHDRAW_STATE', `Mã giao dịch ${txHash} đã gán cho lệnh rút khác.`);
      throw error;
    }
    if (!completed) return err('WITHDRAW_STATE', `Lệnh rút ${id} vừa được xử lý ở nơi khác.`);
    const store = getStore();
    if (!(await store.findTxnByHash(chain, txHash))) {
      await store.saveTxn({
        chain,
        operation: 'vault:withdraw',
        txHash,
        status: 'CONFIRMED',
        fromWallet: null,
        toWallet: request.payoutWallet,
        amount: request.amount,
        reason: null,
        actorRole: role,
        actorAddress: await signerAddressOrNull(chain),
      });
    }
    await releaseLock(request);
    await audit(role, 'vault:reconcile', chain, 'SUCCESS', `Lệnh rút ${id} xác nhận hoàn tất bằng ${txHash}.`, request.payoutWallet);
    return ok(toView(completed));
  } catch (error) {
    return toResult(error);
  }
}

async function resolvePayoutReview(
  request: WithdrawRequestRecord,
  outcome: 'COMPLETED' | 'FAILED',
  reason: string | undefined,
  role: Role,
): Promise<Result<WithdrawRequestView>> {
  const { chain, id } = request;
  if (outcome !== 'FAILED') {
    return err('WITHDRAW_STATE', `Lệnh rút ${id} dừng ở bước đặt ví nhận, chưa rút tiền: chỉ đánh dấu thất bại được.`);
  }
  if (!reason) return err('VALIDATION', 'Đánh dấu thất bại cần lý do.', { reason: ['Nhập lý do.'] });
  if (await getLedger(chain).hasPendingSignerTx()) {
    return err('WITHDRAW_STATE', 'Ví ký ngân hàng còn giao dịch đang chờ; chờ giao dịch đó có kết cục rồi chốt lại.');
  }
  const failed = await getVaultStore().transitionWithdrawRequest({ id, from: 'PAYOUT_REVIEW', to: 'FAILED', reason });
  if (!failed) return err('WITHDRAW_STATE', `Lệnh rút ${id} vừa được xử lý ở nơi khác.`);
  await releaseLock(request);
  await audit(role, 'vault:reconcile', chain, 'SUCCESS', `Lệnh rút ${id} (đặt ví nhận) đánh dấu thất bại: ${reason}`, request.payoutWallet);
  return ok(toView(failed));
}

export async function listMyWithdrawRequests(input: unknown): Promise<Result<WithdrawRequestView[]>> {
  const parsed = chainOnlySchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Chain không hợp lệ.');
  const { chain } = parsed.data;
  try {
    const role = await authorize('vault:withdraw', null, chain);
    const createdBy = await currentActorId(role);
    const rows = await getVaultStore().listWithdrawRequests({ chain, createdBy, limit: 50 });
    return ok(rows.map(toView));
  } catch (error) {
    return toResult(error);
  }
}

export async function listWithdrawReviews(input: unknown): Promise<Result<WithdrawReviewView[]>> {
  const parsed = chainOnlySchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Chain không hợp lệ.');
  const { chain } = parsed.data;
  try {
    await authorize('vault:read', null, chain);
    const ledger = getLedger(chain);
    const rows = await getVaultStore().listWithdrawRequests({ chain, statuses: ['NEEDS_REVIEW', 'PAYOUT_REVIEW'], limit: 20 });
    return ok(
      await Promise.all(
        rows.map(async (row) => ({
          ...toView(row),
          candidates: row.status === 'PAYOUT_REVIEW' ? [] : (await candidatesFor(ledger, row)).map(toCandidate),
        })),
      ),
    );
  } catch (error) {
    return toResult(error);
  }
}
