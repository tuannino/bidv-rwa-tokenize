import 'server-only';

import { findContractAddress, type ChainKey, type TxStatus } from '@bidv/shared';
import { getLedger, LedgerNotImplementedError, receiptTimeoutFor, type ILedgerPort, type TxResult } from '@/lib/ledger';
import { getBankSigner } from '@/lib/signer';
import { assertCan, can, type Role } from '@/lib/rbac';
import { currentRole } from '@/lib/rbac/session';
import { serverEnv } from '@/lib/config/env';
import { formatAmount } from '@/lib/format';
import { getOrderStore, getStore, UniqueConstraintError } from '@/lib/store';
import type { IOrderStore, ITxnStore, OrderRecord } from '@/lib/store';
import type { OrderPermit } from '@/lib/store/order.store.port';
import { readOrderPermitWindow } from '@/lib/store/config-values';
import { authorize, toResult } from './authorize';
import { assertSessionWallet } from './wallet-owner';
import { err, ok, type ErrorCode, type Result } from './result';
import {
  executeOrderSchema,
  expireOrdersSchema,
  orderDailyStatsSchema,
  orderQuerySchema,
  placeOrderSchema,
  preparePermitSchema,
  previewPurchaseSchema,
} from './schemas';
import {
  buildOrderPermitTypedData,
  isPermitChain,
  permitTokenOf,
  settlementSpender,
  splitPermitSignature,
  verifyOrderPermitSignature,
} from './permit';
import {
  INTERVENTION_ORDER_STATUSES,
  type OrderSide,
  type OrderStatus,
} from './purchase.state';
import {
  toSettlementSteps,
  toSettlementView,
  type SettlementStepView,
  type SettlementView,
} from './settlement-steps';
import { readRecallPhase } from './recall.service';
import { tradingBlocked } from './recall-phase';

async function recallTradeBlock(chain: ChainKey): Promise<string | null> {
  const ledger = getLedger(chain);
  let settlementMode: boolean | null = null;
  try { settlementMode = await ledger.isSettlementMode(); }
  catch (error) { if (!(error instanceof LedgerNotImplementedError)) throw error; }
  const verdict = tradingBlocked(await readRecallPhase(chain), settlementMode);
  return verdict.blocked ? verdict.message : null;
}

export interface OrderView {
  id: string;
  chain: ChainKey;
  investorWallet: string;
  side: OrderSide;
  wptAmount: string;
  vndAmount: string;
  status: OrderStatus;
  txHash: string | null;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  steps: SettlementStepView[];
  settlement: SettlementView;
}

export interface OrderExecutionView extends OrderView {
  txHash: string;
  status: OrderStatus;
  txStatus: TxStatus;
  balanceAfter: string;
  paymentBalanceAfter: string;
}

export function toOrderView(order: OrderRecord): OrderView {
  return {
    id: order.id,
    chain: order.chain,
    investorWallet: order.investorWallet,
    side: order.side,
    wptAmount: order.wptAmount,
    vndAmount: order.vndAmount,
    status: order.status,
    txHash: order.txHash,
    reason: order.reason,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    steps: toSettlementSteps(order),
    settlement: toSettlementView(order),
  };
}

export interface PurchasePreviewView {
  chain: ChainKey;
  investorWallet: string;
  side: OrderSide;
  wptAmount: string;
  vndAmount: string;
  canPlaceOrder: boolean;
  blockers: OrderCheckId[];
  checks: OrderCheckResult[];
}

export const INVESTOR_SELL_DISABLED_MESSAGE = 'Nhà đầu tư không được bán token.';

export function investorSellBlocked(side: OrderSide): boolean {
  return side === 'SELL' && !serverEnv().enableInvestorSell;
}

const sellBlockedResult = <T>() =>
  err<T>('VALIDATION', INVESTOR_SELL_DISABLED_MESSAGE, { side: [INVESTOR_SELL_DISABLED_MESSAGE] });

export async function previewPurchase(input: unknown): Promise<Result<PurchasePreviewView>> {
  const parsed = previewPurchaseSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, investorWallet, wptAmount, side } = parsed.data;

  try {
    const role = await currentRole();
    assertCan(role, 'order:place');
    await assertSessionWallet({ role, chain, wallet: investorWallet });
    if (investorSellBlocked(side)) return sellBlockedResult<PurchasePreviewView>();
    const blocked = await recallTradeBlock(chain);
    if (blocked) return err('REQUEST_STATE', blocked);

    const checks = await runOrderChecks(getLedger(chain), {
      side,
      investorWallet,
      wptAmount,
      allowanceSource: isPermitChain(chain) ? { kind: 'will-sign' } : { kind: 'actual' },
    });
    const blockers = checks.results.filter((r) => !r.ok).map((r) => r.id);

    return ok({
      chain,
      investorWallet,
      side,
      wptAmount: wptAmount.toString(),
      vndAmount: checks.vndAmount.toString(),
      canPlaceOrder: blockers.length === 0,
      blockers,
      checks: checks.results,
    });
  } catch (error) {
    return toResult(error);
  }
}

export async function placeOrder(input: unknown): Promise<Result<OrderView>> {
  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, investorWallet, wptAmount, side, clientRequestId, permit } = parsed.data;
  const sidePrefix = SIDE_PREFIX[side];

  try {
    const role = await authorize('order:place', investorWallet, chain);
    await assertSessionWallet({ role, chain, wallet: investorWallet, audit: { action: 'order:place' } });
    const orderStore = getOrderStore();
    const ledger = getLedger(chain);

    const reject = async (code: ErrorCode, reason: string): Promise<Result<OrderView>> => {
      await getStore().appendAudit({
        actorRole: role,
        action: 'order:place',
        target: investorWallet,
        outcome: 'FAILURE',
        detail: `từ chối đặt lệnh ${sidePrefix}${wptAmount} WPT trước khi tạo bản ghi: ${reason}`,
        chain,
      });
      return err(code, reason);
    };

    const blocked = await recallTradeBlock(chain);
    if (blocked) return await reject('REQUEST_STATE', blocked);

    let signed: OrderPermit | null = null;
    if (!isPermitChain(chain)) {
      if (permit) {
        return await reject(
          'VALIDATION',
          `Chain "${chain}" không dùng chữ ký ủy quyền; gửi lệnh không kèm trường permit.`,
        );
      }
    } else {
      if (!permit) {
        return await reject('VALIDATION', 'Lệnh trên chain thật cần chữ ký ủy quyền từ ví.');
      }
      const verdict = await verifyPlacementPermit(ledger, {
        chain,
        side,
        investorWallet,
        wptAmount,
        permit,
      });
      if (!verdict.ok) return await reject('VALIDATION', verdict.reason);
      signed = verdict.permit;
    }

    const repeated = await orderStore.findOrderByClientRequest({ investorWallet, clientRequestId });
    if (repeated) return repeatedOrderResult(repeated, { chain, side, wptAmount });
    if (investorSellBlocked(side)) return await reject('VALIDATION', INVESTOR_SELL_DISABLED_MESSAGE);

    if (signed) {
      const usable = await classifyPlacementPermit(ledger, { side, investorWallet, permit: signed });
      if (!usable.ok) return await reject('VALIDATION', usable.reason);
    }

    const checks = await runOrderChecks(ledger, {
      side,
      investorWallet,
      wptAmount,
      allowanceSource: signed ? { kind: 'signed' } : { kind: 'actual' },
    });
    const blocker = firstFailure(checks.results);
    if (blocker) return await reject(blocker.code, blocker.reason);

    const vndAmount = checks.vndAmount;
    if (signed && side === 'BUY' && signed.value !== vndAmount) {
      return await reject('VALIDATION', PERMIT_REASONS.valueChanged);
    }

    let order: OrderRecord;
    try {
      order = await orderStore.createOrder({
        chain,
        investorWallet,
        clientRequestId,
        side,
        wptAmount: wptAmount.toString(),
        vndAmount: vndAmount.toString(),
        actorRole: role,
        permit: signed,
      });
    } catch (error) {
      if (!isClientRequestConflict(error)) throw error;
      const winner = await orderStore.findOrderByClientRequest({ investorWallet, clientRequestId });
      if (!winner) throw error;
      return repeatedOrderResult(winner, { chain, side, wptAmount });
    }

    await getStore().appendAudit({
      actorRole: role,
      action: 'order:place',
      target: investorWallet,
      outcome: 'SUCCESS',
      detail:
        side === 'BUY'
          ? `đặt lệnh ${order.id}: ${formatAmount(wptAmount)} WPT, phải trả ${formatAmount(vndAmount)} VNDB`
          : `đặt lệnh bán ${order.id}: ${wptAmount} WPT, nhận ${vndAmount} VNDB`,
      chain,
    });

    return await autoSettleCreatedOrder(order, role);
  } catch (error) {
    return toResult(error);
  }
}

const PERMIT_REASONS = {
  valueChanged: 'Giá đã đổi hoặc số lệnh đã đổi so với số đã ký, ký lại.',
  mismatch: 'Chữ ký không khớp ví hoặc nội dung lệnh, ký lại.',
  expiring: 'Chữ ký sắp hết hạn, ký lại.',
  used: 'Chữ ký đã được dùng, ký lại.',
  invalid: 'Chữ ký không hợp lệ.',
  storedUnusable: 'Chữ ký ủy quyền đã hết hạn hoặc đã dùng, đặt lệnh lại để ký mới.',
} as const;

type PermitVerdict = { ok: true; permit: OrderPermit } | { ok: false; reason: string };

async function verifyPlacementPermit(
  ledger: ILedgerPort,
  input: {
    chain: ChainKey;
    side: OrderSide;
    investorWallet: string;
    wptAmount: bigint;
    permit: { value: string; deadline: string; nonce: string; signature: string };
  },
): Promise<PermitVerdict> {
  const { chain, side, investorWallet, wptAmount, permit } = input;
  settlementSpender(chain);
  const value = side === 'BUY' ? await ledger.quotePurchase(wptAmount) : wptAmount;
  if (BigInt(permit.value) !== value) return { ok: false, reason: PERMIT_REASONS.valueChanged };

  const nonce = BigInt(permit.nonce);
  const deadline = BigInt(permit.deadline);
  const signature = permit.signature as `0x${string}`;
  const { token, spender, typedData } = await buildOrderPermitTypedData({
    chain,
    side,
    owner: investorWallet,
    value,
    nonce,
    deadline,
  });
  if (!(await verifyOrderPermitSignature(typedData, signature))) {
    return { ok: false, reason: PERMIT_REASONS.mismatch };
  }
  return {
    ok: true,
    permit: { token, spender, value, nonce, deadline, ...splitPermitSignature(signature) },
  };
}

async function classifyPlacementPermit(
  ledger: ILedgerPort,
  input: { side: OrderSide; investorWallet: string; permit: OrderPermit },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { side, investorWallet, permit } = input;
  const [latest, window] = await Promise.all([ledger.latestBlockTimestamp(), readOrderPermitWindow()]);
  if (permit.deadline < latest + BigInt(window.minRemainingSeconds)) {
    return { ok: false, reason: PERMIT_REASONS.expiring };
  }

  const current = await ledger.permitNonce(permitTokenOf(side), investorWallet);
  if (permit.nonce === current) return { ok: true };
  if (permit.nonce > current) return { ok: false, reason: PERMIT_REASONS.invalid };

  const allowance =
    side === 'BUY'
      ? await ledger.paymentAllowanceOf(investorWallet)
      : await ledger.wptAllowanceOf(investorWallet);
  return allowance >= permit.value ? { ok: true } : { ok: false, reason: PERMIT_REASONS.used };
}

export interface PermitPreparationView {
  chain: ChainKey;
  side: OrderSide;
  wptAmount: string;
  vndAmount: string;
  tokenSymbol: 'VNDB' | 'WPT';
  value: string;
  nonce: string;
  deadline: string;
  deadlineAt: string;
  typedData: {
    domain: { name: string; version: string; chainId: number; verifyingContract: string };
    types: PermitTypedDataTypes;
    primaryType: 'Permit';
    message: { owner: string; spender: string; value: string; nonce: string; deadline: string };
  };
}

type PermitTypedDataTypes = Awaited<
  ReturnType<typeof buildOrderPermitTypedData>
>['typedData']['types'];

export async function preparePermit(input: unknown): Promise<Result<PermitPreparationView>> {
  const parsed = preparePermitSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, investorWallet, wptAmount, side } = parsed.data;

  try {
    const role = await currentRole();
    assertCan(role, 'order:place');
    await assertSessionWallet({ role, chain, wallet: investorWallet });
    if (investorSellBlocked(side)) return sellBlockedResult<PermitPreparationView>();
    if (!isPermitChain(chain)) {
      return err('VALIDATION', `Chain "${chain}" không dùng chữ ký ủy quyền; đặt lệnh không cần ký.`);
    }
    settlementSpender(chain);

    const ledger = getLedger(chain);
    const vndAmount = await ledger.quotePurchase(wptAmount);
    const value = side === 'BUY' ? vndAmount : wptAmount;
    const [nonce, latest, window] = await Promise.all([
      ledger.permitNonce(permitTokenOf(side), investorWallet),
      ledger.latestBlockTimestamp(),
      readOrderPermitWindow(),
    ]);
    const deadline = latest + BigInt(window.ttlSeconds);
    const { typedData } = await buildOrderPermitTypedData({
      chain,
      side,
      owner: investorWallet,
      value,
      nonce,
      deadline,
    });

    return ok({
      chain,
      side,
      wptAmount: wptAmount.toString(),
      vndAmount: vndAmount.toString(),
      tokenSymbol: side === 'BUY' ? 'VNDB' : 'WPT',
      value: value.toString(),
      nonce: nonce.toString(),
      deadline: deadline.toString(),
      deadlineAt: new Date(Number(deadline) * 1000).toISOString(),
      typedData: {
        domain: {
          name: typedData.domain.name,
          version: typedData.domain.version,
          chainId: Number(typedData.domain.chainId),
          verifyingContract: typedData.domain.verifyingContract,
        },
        types: typedData.types,
        primaryType: typedData.primaryType,
        message: {
          owner: typedData.message.owner,
          spender: typedData.message.spender,
          value: value.toString(),
          nonce: nonce.toString(),
          deadline: deadline.toString(),
        },
      },
    });
  } catch (error) {
    return toResult(error);
  }
}

async function autoSettleCreatedOrder(
  order: OrderRecord,
  actorRole: Role,
): Promise<Result<OrderView>> {
  try {
    const settled = await settleStoredOrder(order, actorRole, 'AUTOMATIC');
    if (settled.ok) return settled;
  } catch (error) {
    console.error(`[purchase] tự quyết toán lệnh ${order.id} lỗi ngoài dự kiến:`, error);
  }

  const current = await getOrderStore().findOrder(order.id);
  return ok(toOrderView(current ?? order));
}

function isClientRequestConflict(error: unknown): error is UniqueConstraintError {
  return (
    error instanceof UniqueConstraintError &&
    error.table === 'PurchaseOrder' &&
    error.columns.join('|') === 'investorWallet|clientRequestId'
  );
}

function repeatedOrderResult(
  order: OrderRecord,
  intent: { chain: ChainKey; side: OrderSide; wptAmount: bigint },
): Result<OrderView> {
  const same =
    order.chain === intent.chain &&
    order.side === intent.side &&
    order.wptAmount === intent.wptAmount.toString();
  if (!same) {
    return err(
      'VALIDATION',
      `Mã chống trùng ${order.clientRequestId} đã được dùng cho một lệnh có nội dung khác.`,
    );
  }
  return ok(toOrderView(order));
}

export const ORDER_CHECK_IDS = [
  'price',
  'paymentBalance',
  'allowance',
  'supply',
  'holding',
  'wptAllowance',
  'sellerLiquidity',
  'transferable',
] as const;
export type OrderCheckId = (typeof ORDER_CHECK_IDS)[number];

const SIDE_PREFIX: Record<OrderSide, string> = { BUY: '', SELL: 'bán ' };

export type OrderCheckResult =
  | { id: OrderCheckId; ok: true; detail?: string }
  | {
      id: OrderCheckId;
      ok: false;
      code: ErrorCode;
      reason: string;
      howToFix: string;
      actual?: string;
      required?: string;
    };

interface OrderChecks {
  vndAmount: bigint;
  results: OrderCheckResult[];
}

const passed = (id: OrderCheckId): OrderCheckResult => ({ id, ok: true });

const failed = (
  id: OrderCheckId,
  code: ErrorCode,
  reason: string,
  howToFix: string,
  amounts?: { actual: bigint; required: bigint },
): OrderCheckResult => ({
  id,
  ok: false,
  code,
  reason,
  howToFix,
  ...(amounts
    ? { actual: amounts.actual.toString(), required: amounts.required.toString() }
    : {}),
});

function firstFailure(
  results: readonly OrderCheckResult[],
): Extract<OrderCheckResult, { ok: false }> | null {
  for (const r of results) if (!r.ok) return r;
  return null;
}

export interface OrderCheckInput {
  side: OrderSide;
  investorWallet: string;
  wptAmount: bigint;
  quotedVndAmount?: bigint;
  allowanceSource?: AllowanceSource;
}

export type AllowanceSource =
  | { kind: 'actual' }
  | { kind: 'will-sign' }
  | { kind: 'signed' }
  | { kind: 'stored'; hasPermit: boolean; permitUsable: boolean };

async function runOrderChecks(
  ledger: ILedgerPort,
  input: OrderCheckInput,
): Promise<OrderChecks> {
  const { side, investorWallet, wptAmount, quotedVndAmount } = input;
  const allowanceSource = input.allowanceSource ?? { kind: 'actual' };
  const results: OrderCheckResult[] = [];

  const quotedNow = await ledger.quotePurchase(wptAmount);
  if (quotedVndAmount !== undefined) {
    if (quotedNow !== quotedVndAmount) {
      results.push(
        failed(
          'price',
          'PRICE_CHANGED',
          `Giá bán đã đổi từ lúc đặt lệnh: lệnh chốt ${quotedVndAmount} VNDB, giá hiện tại là ` +
            `${quotedNow} VNDB cho ${wptAmount} WPT. Đặt lại lệnh để xác nhận giá mới.`,
          'Lấy lại báo giá mới rồi đặt lệnh lại. Lệnh cũ không tự thu theo giá mới, ' +
            'nên nhà đầu tư không bị trừ số khác với số đã thấy lúc bấm.',
        ),
      );
      return { vndAmount: quotedVndAmount, results };
    }
    results.push(passed('price'));
  }

  const vndAmount = quotedNow;

  if (side === 'SELL') {
    results.push(
      ...(await runSaleBalanceChecks(ledger, investorWallet, wptAmount, vndAmount, allowanceSource)),
    );
    return { vndAmount, results };
  }

  const paymentBalance = await ledger.paymentBalanceOf(investorWallet);
  if (paymentBalance < vndAmount) {
    results.push(
      failed(
        'paymentBalance',
        'INSUFFICIENT_PAYMENT_BALANCE',
        `Số dư VNDB không đủ: cần ${vndAmount}, ví ${investorWallet} chỉ có ${paymentBalance}.`,
        `Nạp thêm ${vndAmount - paymentBalance} VNDB vào ví ${investorWallet}, ` +
          'hoặc giảm số lượng WPT muốn mua.',
        { actual: paymentBalance, required: vndAmount },
      ),
    );
    return { vndAmount, results };
  }
  results.push(passed('paymentBalance'));

  const allowance = await allowanceCheck(ledger, 'allowance', allowanceSource, investorWallet, vndAmount);
  results.push(allowance);
  if (!allowance.ok) return { vndAmount, results };

  const spv = await ledger.spvWallet();
  if (!spv) {
    results.push(
      failed(
        'supply',
        'INSUFFICIENT_SUPPLY',
        'Chưa phát hành nguồn cung ban đầu, không có WPT nào để bán.',
        'Bộ phận phát hành phải phát hành nguồn cung ban đầu vào ví thanh toán SPV trước ' +
          'khi mở bán. Đây là việc của ngân hàng, nhà đầu tư không tự xử lý được.',
      ),
    );
    return { vndAmount, results };
  }
  const spvBalance = await ledger.balanceOf(spv);
  if (spvBalance < wptAmount) {
    results.push(
      failed(
        'supply',
        'INSUFFICIENT_SUPPLY',
        `Ví thanh toán SPV không đủ WPT: cần ${wptAmount}, chỉ còn ${spvBalance}.`,
        `Giảm số lượng xuống tối đa ${spvBalance} WPT, hoặc chờ ngân hàng bổ sung nguồn cung.`,
      ),
    );
    return { vndAmount, results };
  }
  results.push(passed('supply'));

  const transferable = await ledger.canTransfer(spv, investorWallet, wptAmount);
  if (!transferable.allowed) {
    results.push(
      failed(
        'transferable',
        'LEDGER',
        transferable.reason,
        'Xử lý đúng nguyên nhân nêu ở lý do trên cùng bộ phận tuân thủ: hồ sơ KYC của ví, ' +
          'trạng thái đóng băng, hoặc dự án đang trong giai đoạn tất toán.',
      ),
    );
    return { vndAmount, results };
  }
  results.push(passed('transferable'));

  return { vndAmount, results };
}

async function runSaleBalanceChecks(
  ledger: ILedgerPort,
  investorWallet: string,
  wptAmount: bigint,
  vndAmount: bigint,
  allowanceSource: AllowanceSource,
): Promise<OrderCheckResult[]> {
  const held = await ledger.balanceOf(investorWallet);
  if (held < wptAmount) {
    return [
      failed(
        'holding',
        'INSUFFICIENT_HOLDING',
        `Số WPT đang giữ không đủ để bán: cần ${wptAmount}, ví ${investorWallet} chỉ có ${held}.`,
        `Giảm số lượng bán xuống tối đa ${held} WPT.`,
        { actual: held, required: wptAmount },
      ),
    ];
  }

  const wptAllowance = await allowanceCheck(
    ledger,
    'wptAllowance',
    allowanceSource,
    investorWallet,
    wptAmount,
  );
  if (!wptAllowance.ok) return [passed('holding'), wptAllowance];

  const spv = await ledger.spvWallet();
  if (!spv) {
    return [
      passed('holding'),
      wptAllowance,
      failed(
        'sellerLiquidity',
        'INSUFFICIENT_SELLER_LIQUIDITY',
        'Chưa phát hành nguồn cung ban đầu, chưa có ví thanh toán người bán để nhận lại WPT.',
        'Đây là việc của ngân hàng: phát hành nguồn cung vào ví thanh toán SPV trước khi mở mua lại.',
      ),
    ];
  }
  const liquidity = await ledger.paymentBalanceOf(spv);
  if (liquidity < vndAmount) {
    return [
      passed('holding'),
      wptAllowance,
      failed(
        'sellerLiquidity',
        'INSUFFICIENT_SELLER_LIQUIDITY',
        `Ví thanh toán người bán không đủ VNDB để mua lại: cần ${vndAmount}, chỉ còn ${liquidity}.`,
        'Giảm số lượng bán, hoặc chờ người bán bổ sung VNDB vào ví thanh toán.',
        { actual: liquidity, required: vndAmount },
      ),
    ];
  }

  const transferable = await ledger.canTransfer(investorWallet, spv, wptAmount);
  if (!transferable.allowed) {
    return [
      passed('holding'),
      wptAllowance,
      passed('sellerLiquidity'),
      failed(
        'transferable',
        'LEDGER',
        transferable.reason,
        'Xử lý đúng nguyên nhân nêu ở lý do trên cùng bộ phận tuân thủ: hồ sơ KYC của ví, ' +
          'trạng thái đóng băng, hoặc dự án đang trong giai đoạn tất toán.',
      ),
    ];
  }
  return [passed('holding'), wptAllowance, passed('sellerLiquidity'), passed('transferable')];
}

async function allowanceCheck(
  ledger: ILedgerPort,
  id: 'allowance' | 'wptAllowance',
  source: AllowanceSource,
  investorWallet: string,
  required: bigint,
): Promise<OrderCheckResult> {
  const unit = id === 'allowance' ? 'VNDB' : 'WPT';
  if (source.kind === 'will-sign') {
    return {
      id,
      ok: true,
      detail: `Sẽ cấp bằng chữ ký ví khi đặt lệnh: cho phép chi đúng ${required} ${unit} cho lệnh này.`,
    };
  }
  if (source.kind === 'signed') {
    return { id, ok: true, detail: `Đã cấp bằng chữ ký ví vừa kiểm: ${required} ${unit}.` };
  }
  if (source.kind === 'stored' && source.permitUsable) {
    return { id, ok: true, detail: `Chữ ký ủy quyền đã lưu còn hiệu lực: ${required} ${unit}.` };
  }

  const actual =
    id === 'allowance'
      ? await ledger.paymentAllowanceOf(investorWallet)
      : await ledger.wptAllowanceOf(investorWallet);
  if (actual >= required) return passed(id);

  const resign = source.kind === 'stored' && source.hasPermit ? ` ${PERMIT_REASONS.storedUnusable}` : '';
  return failed(
    id,
    'INSUFFICIENT_ALLOWANCE',
    `Ủy quyền ${unit} không đủ: cần ${required}, đã cấp ${actual}. ` +
      'Nhà đầu tư phải approve cho hợp đồng khớp lệnh trước.' +
      resign,
    id === 'allowance'
      ? `Nhà đầu tư xác nhận trong ví của mình cho phép hệ thống trừ tối đa ${required} VNDB. ` +
          'Đây là bước xác nhận thanh toán, làm một lần trước khi khớp lệnh.'
      : `Nhà đầu tư xác nhận trong ví cho phép hợp đồng khớp lệnh chuyển tối đa ${required} WPT.`,
    { actual, required },
  );
}

async function storedPermitState(
  ledger: ILedgerPort,
  order: OrderRecord,
): Promise<{ hasPermit: boolean; permitUsable: boolean }> {
  if (!order.permit || !isPermitChain(order.chain)) {
    return { hasPermit: order.permit !== null, permitUsable: false };
  }
  const [nonce, latest, window] = await Promise.all([
    ledger.permitNonce(permitTokenOf(order.side), order.investorWallet),
    ledger.latestBlockTimestamp(),
    readOrderPermitWindow(),
  ]);
  return {
    hasPermit: true,
    permitUsable:
      order.permit.nonce === nonce &&
      order.permit.deadline >= latest + BigInt(window.minRemainingSeconds),
  };
}

async function auditExecution(
  store: ITxnStore,
  order: OrderRecord,
  actorRole: Role,
  path: ExecutionPath,
  outcome: 'SUCCESS' | 'FAILURE',
  detail: string,
): Promise<void> {
  await store.appendAudit({
    actorRole,
    action: path === 'AUTOMATIC' ? 'order:auto-execute' : 'order:intervene',
    target: order.investorWallet,
    outcome,
    detail: `${path === 'AUTOMATIC' ? 'tự động' : 'can thiệp tay'}, lệnh ${order.id}: ${detail}`,
    chain: order.chain,
  });
}

type ExecutionPath = 'AUTOMATIC' | 'MANUAL';

export async function executeOrder(input: unknown): Promise<Result<OrderExecutionView>> {
  const parsed = executeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, orderId } = parsed.data;

  const orderStore = getOrderStore();

  try {
    const order = await orderStore.findOrder(orderId);
    if (!order) {
      return err('ORDER_STATE', `Không có lệnh nào với mã ${orderId}.`);
    }
    if (order.chain !== chain) {
      return err(
        'ORDER_STATE',
        `Lệnh ${orderId} thuộc chain "${order.chain}", không khớp được trên chain "${chain}".`,
      );
    }
    if (!INTERVENTION_ORDER_STATUSES.includes(order.status)) {
      return err(
        'ORDER_STATE',
        `Lệnh ${orderId} đang ở trạng thái ${order.status}, không cần can thiệp. ` +
          `Chỉ lệnh kẹt ở ${INTERVENTION_ORDER_STATUSES.join(' hoặc ')} mới can thiệp được.`,
      );
    }

    const executorRole = await authorize('order:execute', order.investorWallet, chain);

    if (order.status === 'CHECKING') {
      return await settleStoredOrder(order, executorRole, 'MANUAL');
    }
    if (order.txHash) {
      return await reconcileExecutingOrder(order, executorRole);
    }

    return await recoverExecutingWithoutTx(order, executorRole);
  } catch (error) {
    return toResult(error);
  }
}

async function settleStoredOrder(
  order: OrderRecord,
  executorRole: Role,
  path: ExecutionPath,
): Promise<Result<OrderExecutionView>> {
  const txnStore = getStore();
  const orderStore = getOrderStore();
  const ledger = getLedger(order.chain);
  const orderId = order.id;

  const checking =
    order.status === 'CHECKING'
      ? order
      : await orderStore.transitionOrder({ id: orderId, from: ['PLACED'], to: 'CHECKING' });
  if (!checking) {
    return err(
      'ORDER_STATE',
      `Lệnh ${orderId} vừa được một tiến trình khác nhận xử lý. Không khớp lần hai.`,
    );
  }

  const permitState = await storedPermitState(ledger, checking);
  const checks = await runOrderChecks(ledger, {
    side: checking.side,
    investorWallet: checking.investorWallet,
    wptAmount: BigInt(checking.wptAmount),
    quotedVndAmount: BigInt(checking.vndAmount),
    allowanceSource: isPermitChain(checking.chain)
      ? { kind: 'stored', ...permitState }
      : { kind: 'actual' },
  });
  const check = firstFailure(checks.results);
  if (check) {
    return finalizeOrderFailure(
      txnStore,
      orderStore,
      ledger,
      checking,
      executorRole,
      path,
      {
        from: ['CHECKING'],
        to: 'REJECTED',
        reason: check.reason,
        code: check.code,
        detail: `bị từ chối trước khi gửi tx: ${check.reason}`,
      },
    );
  }

  const executing = await orderStore.transitionOrder({
    id: orderId,
    from: ['CHECKING'],
    to: 'EXECUTING',
  });
  if (!executing) {
    return err(
      'ORDER_STATE',
      `Lệnh ${orderId} đã được một tiến trình khác gửi đi. Không gửi giao dịch lần hai.`,
    );
  }

  const permit = permitState.permitUsable ? executing.permit : null;
  return sendAndSettle(txnStore, orderStore, ledger, executing, executorRole, path, permit);
}

async function reconcileExecutingOrder(
  order: OrderRecord,
  executorRole: Role,
): Promise<Result<OrderExecutionView>> {
  const txnStore = getStore();
  const orderStore = getOrderStore();
  const ledger = getLedger(order.chain);
  const txHash = order.txHash!;

  let receipt: TxResult;
  try {
    receipt = await ledger.waitReceipt(txHash, receiptTimeoutFor(order.chain));
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Lỗi không xác định khi đối soát giao dịch.';
    return finalizeOrderFailure(
      txnStore,
      orderStore,
      ledger,
      order,
      executorRole,
      'MANUAL',
      {
        from: ['EXECUTING'],
        to: 'FAILED',
        reason,
        txHash,
        code: 'LEDGER',
        detail: `đối soát tx ${txHash}: chờ biên nhận lỗi: ${reason}`,
        originalError: error,
        receiptUnknown: true,
      },
    );
  }
  const existingTxn = await txnStore.findTxnByHash(order.chain, txHash);
  if (existingTxn) {
    await txnStore.updateTxnStatus(existingTxn.id, receipt.status, receipt.reason);
  } else {
    await txnStore.saveTxn({
      chain: order.chain,
      operation: order.side === 'SELL' ? 'sale' : 'purchase',
      txHash,
      status: receipt.status,
      fromWallet: order.side === 'SELL' ? order.investorWallet : null,
      toWallet: order.side === 'SELL' ? null : order.investorWallet,
      amount: order.wptAmount,
      reason: receipt.reason ?? null,
      actorRole: executorRole,
      actorAddress: await bankAddressOrNull(order.chain),
    });
  }

  if (receipt.status !== 'CONFIRMED') {
    const reason = receipt.reason ?? `Giao dịch khớp lệnh kết thúc ở trạng thái ${receipt.status}.`;
    return finalizeOrderFailure(
      txnStore,
      orderStore,
      ledger,
      order,
      executorRole,
      'MANUAL',
      {
        from: ['EXECUTING'],
        to: 'FAILED',
        reason,
        txHash,
        code: 'LEDGER',
        detail: `đối soát tx ${txHash} ${receipt.status}: ${reason}`,
        ...(receipt.status === 'FAILED' ? {} : { receiptUnknown: true as const }),
      },
    );
  }

  return completeOrderFromChain(
    txnStore,
    orderStore,
    ledger,
    order,
    executorRole,
    'MANUAL',
    txHash,
    `đối soát tx ${txHash} ${receipt.status}, không phát lại giao dịch`,
  );
}

interface OrderFailure {
  from: readonly OrderStatus[];
  to: Extract<OrderStatus, 'FAILED' | 'REJECTED'>;
  reason: string;
  txHash?: string;
  code: ErrorCode;
  detail: string;
  originalError?: unknown;
  receiptUnknown?: true;
}

const RECEIPT_UNKNOWN_MESSAGE =
  'Giao dịch đã gửi, chưa có xác nhận. Lệnh giữ trạng thái đang quyết toán, ngân hàng sẽ đối soát.';

async function finalizeOrderFailure(
  txnStore: ITxnStore,
  orderStore: IOrderStore,
  ledger: ILedgerPort,
  order: OrderRecord,
  executorRole: Role,
  path: ExecutionPath,
  failure: OrderFailure,
): Promise<Result<OrderExecutionView>> {
  if (supportsOrderSettlementLookup(order.chain)) {
    let lookup: Awaited<ReturnType<ILedgerPort['findOrderSettlement']>>;
    try {
      lookup = await ledger.findOrderSettlement(order.id);
    } catch (error) {
      const reason =
        `Không tra được trạng thái quyết toán của lệnh ${order.id}; giữ nguyên trạng thái để tránh ghi sai: ` +
        (error instanceof Error ? error.message : 'lỗi RPC không xác định.');
      await auditExecution(txnStore, order, executorRole, path, 'FAILURE', reason);
      return err('LEDGER', reason);
    }

    if (lookup.status === 'SETTLED') {
      return completeOrderFromChain(
        txnStore,
        orderStore,
        ledger,
        order,
        executorRole,
        path,
        lookup.txHash,
        `đối soát từ chuỗi sau lỗi cục bộ: ${failure.reason}`,
      );
    }
    if (lookup.status === 'SETTLED_TX_UNKNOWN') {
      const reason =
        `Lệnh ${order.id} đã quyết toán trên chuỗi, chưa tìm thấy mã giao dịch; ` +
        'giữ nguyên trạng thái để đối soát.';
      await auditExecution(txnStore, order, executorRole, path, 'FAILURE', reason);
      return err('LEDGER', reason);
    }
  }

  if (failure.receiptUnknown) {
    await auditExecution(
      txnStore,
      order,
      executorRole,
      path,
      'FAILURE',
      `${failure.detail}; chưa có biên nhận, chờ đối soát`,
    );
    return err('LEDGER', RECEIPT_UNKNOWN_MESSAGE);
  }

  await orderStore.transitionOrder({
    id: order.id,
    from: failure.from,
    to: failure.to,
    reason: failure.reason,
    txHash: failure.txHash,
  });
  await auditExecution(txnStore, order, executorRole, path, 'FAILURE', failure.detail);
  return failure.originalError === undefined
    ? err(failure.code, failure.reason)
    : toResult(failure.originalError);
}

function supportsOrderSettlementLookup(chain: ChainKey): boolean {
  return chain === 'mock' || Boolean(findContractAddress(chain, 'OrderSettlement'));
}

async function completeOrderFromChain(
  txnStore: ITxnStore,
  orderStore: IOrderStore,
  ledger: ILedgerPort,
  order: OrderRecord,
  executorRole: Role,
  path: ExecutionPath,
  txHash: string,
  detail: string,
): Promise<Result<OrderExecutionView>> {
  const existingTxn = await txnStore.findTxnByHash(order.chain, txHash);
  if (existingTxn) {
    await txnStore.updateTxnStatus(existingTxn.id, 'CONFIRMED');
  } else {
    await txnStore.saveTxn({
      chain: order.chain,
      operation: order.side === 'SELL' ? 'sale' : 'purchase',
      txHash,
      status: 'CONFIRMED',
      fromWallet: order.side === 'SELL' ? order.investorWallet : null,
      toWallet: order.side === 'SELL' ? null : order.investorWallet,
      amount: order.wptAmount,
      reason: null,
      actorRole: executorRole,
      actorAddress: await bankAddressOrNull(order.chain),
    });
  }

  const completed = await orderStore.transitionOrder({
    id: order.id,
    from: [order.status],
    to: 'COMPLETED',
    txHash,
    reason: null,
  });
  const current = completed ?? (await orderStore.findOrder(order.id));
  if (!current || current.status !== 'COMPLETED' || current.txHash !== txHash) {
    return err(
      'ORDER_STATE',
      `Lệnh ${order.id} đã quyết toán trên chuỗi nhưng trạng thái database vừa thay đổi; cần đối soát lại.`,
    );
  }

  await auditExecution(txnStore, current, executorRole, path, 'SUCCESS', `${detail}; đối soát từ chuỗi`);
  const [balanceAfter, paymentBalanceAfter] = await Promise.all([
    ledger.balanceOf(order.investorWallet),
    ledger.paymentBalanceOf(order.investorWallet),
  ]);
  return ok({
    ...toOrderView(current),
    txHash,
    status: 'COMPLETED',
    txStatus: 'CONFIRMED',
    balanceAfter: balanceAfter.toString(),
    paymentBalanceAfter: paymentBalanceAfter.toString(),
  });
}

async function recoverExecutingWithoutTx(
  order: OrderRecord,
  executorRole: Role,
): Promise<Result<OrderExecutionView>> {
  const txnStore = getStore();
  const orderStore = getOrderStore();
  const ledger = getLedger(order.chain);

  if (!supportsOrderSettlementLookup(order.chain)) {
    const reason =
      'Lệnh đang EXECUTING nhưng chưa lưu được mã giao dịch; chain này không có khóa chống trùng để gửi lại an toàn. ' +
      'Cần đối soát tay, tuyệt đối không gửi lại.';
    await auditExecution(txnStore, order, executorRole, 'MANUAL', 'FAILURE', reason);
    return err('ORDER_STATE', reason);
  }

  let lookup: Awaited<ReturnType<ILedgerPort['findOrderSettlement']>>;
  try {
    lookup = await ledger.findOrderSettlement(order.id);
  } catch (error) {
    const reason =
      `Không tra được trạng thái quyết toán của lệnh ${order.id}; giữ nguyên EXECUTING: ` +
      (error instanceof Error ? error.message : 'lỗi RPC không xác định.');
    await auditExecution(txnStore, order, executorRole, 'MANUAL', 'FAILURE', reason);
    return err('LEDGER', reason);
  }
  if (lookup.status === 'SETTLED') {
    return completeOrderFromChain(
      txnStore,
      orderStore,
      ledger,
      order,
      executorRole,
      'MANUAL',
      lookup.txHash,
      'phục hồi lệnh EXECUTING mất mã giao dịch',
    );
  }
  if (lookup.status === 'SETTLED_TX_UNKNOWN') {
    const reason =
      `Lệnh ${order.id} đã quyết toán trên chuỗi, chưa tìm thấy mã giao dịch; giữ nguyên EXECUTING.`;
    await auditExecution(txnStore, order, executorRole, 'MANUAL', 'FAILURE', reason);
    return err('LEDGER', reason);
  }

  const checking = await orderStore.transitionOrder({
    id: order.id,
    from: ['EXECUTING'],
    to: 'CHECKING',
    txHash: null,
    reason: null,
    requireEmptyTxHash: true,
  });
  if (!checking) {
    return err(
      'ORDER_STATE',
      `Lệnh ${order.id} vừa được một tiến trình khác phục hồi. Không gửi giao dịch lần hai.`,
    );
  }
  return settleStoredOrder(checking, executorRole, 'MANUAL');
}

async function sendAndSettle(
  txnStore: ITxnStore,
  orderStore: IOrderStore,
  ledger: ILedgerPort,
  order: OrderRecord,
  executorRole: Role,
  path: ExecutionPath,
  permit: OrderPermit | null,
): Promise<Result<OrderExecutionView>> {
  const { id, chain, investorWallet } = order;
  const wptAmount = BigInt(order.wptAmount);

  let pending: TxResult;
  try {
    const settlementOrder = {
      orderId: id,
      investor: investorWallet,
      wptAmount,
      vndAmount: BigInt(order.vndAmount),
      ...(permit
        ? { permit: { value: permit.value, deadline: permit.deadline, v: permit.v, r: permit.r, s: permit.s } }
        : {}),
    };
    pending =
      order.side === 'SELL'
        ? await ledger.executeSale(settlementOrder)
        : await ledger.executePurchase(settlementOrder);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Lỗi không xác định khi gửi giao dịch.';
    return finalizeOrderFailure(
      txnStore,
      orderStore,
      ledger,
      order,
      executorRole,
      path,
      {
        from: ['EXECUTING'],
        to: 'FAILED',
        reason,
        code: 'LEDGER',
        detail: `gửi giao dịch thất bại: ${reason}`,
        originalError: error,
      },
    );
  }

  await orderStore.attachOrderTxHash({ id, txHash: pending.txHash });
  const savedTxn = await txnStore.saveTxn({
    chain,
    operation: order.side === 'SELL' ? 'sale' : 'purchase',
    txHash: pending.txHash,
    status: pending.status,
    fromWallet: order.side === 'SELL' ? investorWallet : null,
    toWallet: order.side === 'SELL' ? null : investorWallet,
    amount: order.wptAmount,
    reason: null,
    actorRole: executorRole,
    actorAddress: await bankAddressOrNull(chain),
  });

  let receipt: TxResult;
  try {
    receipt = await ledger.waitReceipt(pending.txHash, receiptTimeoutFor(chain));
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Lỗi không xác định khi chờ biên nhận.';
    return finalizeOrderFailure(
      txnStore,
      orderStore,
      ledger,
      order,
      executorRole,
      path,
      {
        from: ['EXECUTING'],
        to: 'FAILED',
        reason,
        txHash: pending.txHash,
        code: 'LEDGER',
        detail: `chờ biên nhận tx ${pending.txHash} lỗi: ${reason}`,
        originalError: error,
        receiptUnknown: true,
      },
    );
  }
  await txnStore.updateTxnStatus(savedTxn.id, receipt.status, receipt.reason);

  if (receipt.status !== 'CONFIRMED') {
    const reason = receipt.reason ?? `Giao dịch khớp lệnh kết thúc ở trạng thái ${receipt.status}.`;
    return finalizeOrderFailure(
      txnStore,
      orderStore,
      ledger,
      order,
      executorRole,
      path,
      {
        from: ['EXECUTING'],
        to: 'FAILED',
        reason,
        txHash: receipt.txHash,
        code: 'LEDGER',
        detail: `tx ${receipt.txHash} ${receipt.status}: ${reason}`,
        ...(receipt.status === 'FAILED' ? {} : { receiptUnknown: true as const }),
      },
    );
  }

  const completed = await orderStore.transitionOrder({
    id,
    from: ['EXECUTING'],
    to: 'COMPLETED',
    txHash: receipt.txHash,
  });
  await auditExecution(
    txnStore,
    order,
    executorRole,
    path,
    'SUCCESS',
    `khớp ${SIDE_PREFIX[order.side]}${order.wptAmount} WPT / ${order.vndAmount} VNDB; tx ${receipt.txHash} ${receipt.status}`,
  );

  const balanceAfter = await ledger.balanceOf(investorWallet);
  const paymentBalanceAfter = await ledger.paymentBalanceOf(investorWallet);

  const finalOrder = completed ?? (await orderStore.findOrder(id)) ?? order;
  return ok({
    ...toOrderView(finalOrder),
    txHash: receipt.txHash,
    status: finalOrder.status,
    txStatus: receipt.status,
    balanceAfter: balanceAfter.toString(),
    paymentBalanceAfter: paymentBalanceAfter.toString(),
  });
}

async function bankAddressOrNull(chain: ChainKey): Promise<string | null> {
  try {
    return await getBankSigner(chain).getAddress();
  } catch {
    return null;
  }
}

export async function listOrders(input: unknown): Promise<Result<OrderView[]>> {
  const parsed = orderQuerySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, investorWallet, status, side, orderId, fromDate, toDate, limit } = parsed.data;

  try {
    const role = await authorize('order:read', investorWallet ?? null, chain ?? null);

    const seesEveryOrder = can(role, 'order:read:all');
    if (!seesEveryOrder && !investorWallet) {
      return err(
        'VALIDATION',
        'Thiếu địa chỉ ví. Vai này chỉ xem được lệnh của một ví cụ thể.',
        { investorWallet: ['Bắt buộc với vai không có quyền xem toàn bộ lệnh.'] },
      );
    }
    if (!seesEveryOrder && !chain) {
      return err('VALIDATION', 'Thiếu chain. Vai này chỉ xem được lệnh của một ví trên một chain.', {
        chain: ['Bắt buộc với vai không có quyền xem toàn bộ lệnh.'],
      });
    }
    if (!seesEveryOrder && chain && investorWallet) {
      await assertSessionWallet({ role, chain, wallet: investorWallet, audit: { action: 'order:read' } });
    }

    const rows = await getOrderStore().listOrders({
      chain,
      investorWallet,
      status,
      side,
      id: orderId,
      ...orderCreatedRange(fromDate, toDate),
      limit,
    });
    return ok(rows.map(toOrderView));
  } catch (error) {
    return toResult(error);
  }
}

const BUSINESS_UTC_OFFSET = '+07:00';
const BUSINESS_UTC_OFFSET_MS = 7 * 3_600_000;

const startOfBusinessDay = (date: string): string =>
  new Date(`${date}T00:00:00${BUSINESS_UTC_OFFSET}`).toISOString();

const nextDay = (date: string): string =>
  new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export function orderCreatedRange(fromDate?: string, toDate?: string) {
  return {
    createdFrom: fromDate ? startOfBusinessDay(fromDate) : undefined,
    createdTo: toDate ? startOfBusinessDay(nextDay(toDate)) : undefined,
  };
}

const businessToday = (): string =>
  new Date(Date.now() + BUSINESS_UTC_OFFSET_MS).toISOString().slice(0, 10);

export interface DailySideStats {
  count: number;
  wptAmount: string;
  vndAmount: string;
}

export interface OrderDailyStatsView {
  date: string;
  from: string;
  to: string;
  bySide: Record<OrderSide, DailySideStats>;
  tiles: Array<{
    id: 'buyCount' | 'buyValue' | 'sellCount' | 'sellValue';
    label: string;
    value: string;
    unit: 'lệnh' | 'VNDB';
  }>;
}

export async function orderDailyStats(input: unknown): Promise<Result<OrderDailyStatsView>> {
  const parsed = orderDailyStatsSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain } = parsed.data;
  const date = parsed.data.date ?? businessToday();

  try {
    assertCan(await currentRole(), 'order:read:all');

    const from = startOfBusinessDay(date);
    const to = startOfBusinessDay(nextDay(date));
    const bySide = await getOrderStore().summarizeCompleted({ chain, from, to });

    return ok({
      date,
      from,
      to,
      bySide,
      tiles: [
        { id: 'buyCount', label: 'Lệnh mua đã khớp', value: String(bySide.BUY.count), unit: 'lệnh' },
        { id: 'buyValue', label: 'Giá trị mua đã khớp', value: bySide.BUY.vndAmount, unit: 'VNDB' },
        { id: 'sellCount', label: 'Lệnh bán đã khớp', value: String(bySide.SELL.count), unit: 'lệnh' },
        { id: 'sellValue', label: 'Giá trị bán đã khớp', value: bySide.SELL.vndAmount, unit: 'VNDB' },
      ],
    });
  } catch (error) {
    return toResult(error);
  }
}

export async function expireStaleOrders(input: unknown): Promise<Result<{ expired: number }>> {
  const parsed = expireOrdersSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { olderThanMinutes } = parsed.data;

  try {
    const role = await authorize('order:expire', null, null);

    const createdBefore = new Date(Date.now() - olderThanMinutes * 60_000).toISOString();
    const expired = await getOrderStore().expireOrders({ createdBefore });

    if (expired > 0) {
      await getStore().appendAudit({
        actorRole: role,
        action: 'order:expire',
        target: null,
        outcome: 'SUCCESS',
        detail: `${expired} lệnh treo quá ${olderThanMinutes} phút đã chuyển sang EXPIRED`,
        chain: null,
      });
    }

    return ok({ expired });
  } catch (error) {
    return toResult(error);
  }
}
