import 'server-only';

import type { ChainKey } from '@bidv/shared';
import {
  getLedger,
  LedgerError,
  MAX_TOKEN_WALLETS,
  receiptTimeoutFor,
  type ChainDistribution,
  type ILedgerPort,
  type TxResult,
} from '@/lib/ledger';
import { assertCan, type Role } from '@/lib/rbac';
import { currentActorId, currentRole } from '@/lib/rbac/session';
import {
  getDistributionStore,
  getOrderStore,
  getStore,
  isActivePeriodStatus,
  MAX_BULK_ROWS,
  UniqueConstraintError,
} from '@/lib/store';
import type {
  DistributionPayoutRecord,
  DistributionPayoutStatus,
  DistributionPeriodRecord,
  IDistributionStore,
  ITxnStore,
} from '@/lib/store';
import {
  readDistributionBatchSize,
  readDistributionDustWallet,
  readDistributionMaxBatchesPerRun,
} from '@/lib/store/config-values';
import { authorize, toResult } from './authorize';
import { err, ok, type Result } from './result';
import {
  distributionPeriodQuerySchema,
  distributionPeriodSchema,
  openPeriodSchema,
} from './schemas';
import type { ErrorCode } from './result';
import { readRecallPhase } from './recall.service';

export const MAX_RECIPIENT_SCAN = MAX_TOKEN_WALLETS;

const RECHECK_RECEIPT_TIMEOUT_MS = 1_000;

export const isPayable = (row: { status: DistributionPayoutStatus }) =>
  row.status !== 'PAID' && row.status !== 'EXPIRED';

export interface DistributionPeriodView {
  id: string;
  periodKey: string;
  chain: ChainKey;
  snapshotId: number;
  totalAmount: string;
  totalSupplyAt: string;
  status: DistributionPeriodRecord['status'];
  openedAt: string;
  completedAt: string | null;
  distributionId: number | null;
  vaultCloseStatus: DistributionPeriodRecord['vaultCloseStatus'];
  vaultPeriodRef: number | null;
  vaultCloseTxHash: string | null;
  openTxHash: string | null;
  approvalStatus: DistributionPeriodRecord['approvalStatus'];
  expectedAmount: string | null;
  approvedAmount: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  reapprovedFrom: string | null;
  active: boolean;
}

export interface PayoutAllocation {
  investorWallet: string;
  balanceAt: string;
  amount: string;
}

export interface DistributionPreviewView {
  period: DistributionPeriodView;
  allocations: PayoutAllocation[];
  allocated: string;
  dust: string;
  dustWallet: string | null;
}

export interface DistributionRunView {
  period: DistributionPeriodView;
  batchSize: number;
  maxBatches: number;
  batches: number;
  paid: number;
  failed: number;
  zero: number;
  reconciled: number;
  expired: number;
  vault: VaultSyncOutcome;
  outstanding: number;
  paidAmount: string;
  dust: string;
  dustWallet: string | null;
}

export interface DistributionStatusView {
  period: DistributionPeriodView;
  payoutCounts: Record<string, number>;
  paidAmount: string;
  outstanding: number;
}

function toPeriodView(period: DistributionPeriodRecord): DistributionPeriodView {
  return {
    id: period.id,
    periodKey: period.periodKey,
    chain: period.chain,
    snapshotId: period.snapshotId,
    totalAmount: period.totalAmount,
    totalSupplyAt: period.totalSupplyAt,
    status: period.status,
    openedAt: period.openedAt,
    completedAt: period.completedAt,
    distributionId: period.distributionId,
    vaultCloseStatus: period.vaultCloseStatus,
    vaultPeriodRef: period.vaultPeriodRef,
    vaultCloseTxHash: period.vaultCloseTxHash,
    openTxHash: period.openTxHash,
    approvalStatus: period.approvalStatus,
    expectedAmount: period.expectedAmount,
    approvedAmount: period.approvedAmount,
    approvedBy: period.approvedBy,
    approvedAt: period.approvedAt,
    reapprovedFrom: period.reapprovedFrom,
    active: isActivePeriodStatus(period.status),
  };
}

export { toPeriodView };

export function shareOf(totalAmount: bigint, balanceAt: bigint, totalSupplyAt: bigint): bigint {
  return (totalAmount * balanceAt) / totalSupplyAt;
}

async function allocate(
  ledger: ILedgerPort,
  period: DistributionPeriodRecord,
  wallets: readonly string[],
): Promise<PayoutAllocation[]> {
  const totalAmount = BigInt(period.totalAmount);
  const totalSupplyAt = BigInt(period.totalSupplyAt);

  const rows: PayoutAllocation[] = [];
  for (const wallet of wallets) {
    const balanceAt = await ledger.balanceOfAt(wallet, period.snapshotId);
    rows.push({
      investorWallet: wallet,
      balanceAt: balanceAt.toString(),
      amount: shareOf(totalAmount, balanceAt, totalSupplyAt).toString(),
    });
  }
  return rows;
}

function sumAmount(rows: readonly { amount: string }[]): bigint {
  return rows.reduce((total, row) => total + BigInt(row.amount), 0n);
}

function dustNote(dust: bigint, dustWallet: string | null): string {
  if (dust === 0n) return 'không có phần dư';
  return (
    `phần dư ${dust} VNDB ở lại dự trữ của kỳ, về quỹ chưa phân bổ khi đóng kỳ` +
    (dustWallet ? ` (ví nhận phần dư cấu hình ${dustWallet} không còn được chuyển tới)` : '')
  );
}

export interface Recipients {
  wallets: string[];
  truncated: boolean;
}

export async function collectRecipients(chain: ChainKey, ledger: ILedgerPort): Promise<Recipients> {
  const seen = new Map<string, string>();
  let truncated = false;

  const add = (wallet: string) => {
    const key = wallet.toLowerCase();
    if (!seen.has(key)) seen.set(key, wallet);
  };

  const orders = await getOrderStore().listOrders({
    chain,
    status: 'COMPLETED',
    limit: MAX_RECIPIENT_SCAN,
  });
  if (orders.length >= MAX_RECIPIENT_SCAN) truncated = true;
  for (const order of orders) add(order.investorWallet);

  const distributionStore = getDistributionStore();
  const periods = await distributionStore.listPeriods({ chain, limit: MAX_RECIPIENT_SCAN });
  if (periods.length >= MAX_RECIPIENT_SCAN) truncated = true;
  for (const period of periods) {
    const payouts = await distributionStore.listPayouts({
      periodId: period.id,
      limit: MAX_RECIPIENT_SCAN,
    });
    if (payouts.length >= MAX_RECIPIENT_SCAN) truncated = true;
    for (const payout of payouts) add(payout.investorWallet);
  }

  const spv = await ledger.spvWallet();
  if (spv) add(spv);

  const tokenWallets = await ledger.listTokenWallets();
  if (tokenWallets.truncated) truncated = true;
  for (const entry of tokenWallets.wallets) add(entry.wallet);

  return { wallets: [...seen.values()], truncated };
}

function truncatedError<T>(): Result<T> {
  return err(
    'UNKNOWN',
    `Danh sách người nhận chạm giới hạn quét ${MAX_RECIPIENT_SCAN} ví, nên nó KHÔNG đầy đủ và ` +
      `không được dùng để chia. Chia cho một phần người nắm giữ rồi đánh dấu kỳ hoàn tất là sai ` +
      `tệ hơn chưa chia. Cần phân trang thật (Indexer) trước khi chia ở quy mô này.`,
  );
}

export async function findPeriodOnChain(
  store: IDistributionStore,
  chain: ChainKey,
  ref: { periodId?: string; periodKey?: string },
): Promise<DistributionPeriodRecord | Result<never>> {
  const period = ref.periodId
    ? await store.findPeriod(ref.periodId)
    : await store.findPeriodByKey(ref.periodKey as string);

  if (!period) {
    return err(
      'PERIOD_STATE',
      `Không có kỳ chia nào với ${ref.periodId ? `mã ${ref.periodId}` : `mã kỳ "${ref.periodKey}"`}.`,
    );
  }
  if (period.chain !== chain) {
    return err(
      'PERIOD_STATE',
      `Kỳ "${period.periodKey}" thuộc chain "${period.chain}", không xử lý được trên chain "${chain}".`,
    );
  }
  return period;
}

export function isPeriod(
  value: DistributionPeriodRecord | Result<never>,
): value is DistributionPeriodRecord {
  return 'periodKey' in value;
}

export interface ChainContext {
  chain: ChainKey;
  ledger: ILedgerPort;
  store: IDistributionStore;
  txnStore: ITxnStore;
  role: Role;
  actor: string;
}

export function chainContext(chain: ChainKey, role: Role, actor: string): ChainContext {
  return { chain, ledger: getLedger(chain), store: getDistributionStore(), txnStore: getStore(), role, actor };
}

async function auditOpening(
  ctx: ChainContext,
  periodKey: string,
  outcome: 'SUCCESS' | 'FAILURE',
  detail: string,
): Promise<void> {
  await ctx.txnStore.appendAudit({
    actorRole: ctx.role,
    action: 'distribution:snapshot',
    target: periodKey,
    outcome,
    detail,
    chain: ctx.chain,
  });
}

function openRejectedCode(error: LedgerError): ErrorCode {
  if (/phần chưa phân bổ/.test(error.message)) return 'INSUFFICIENT_PROFIT_POOL';
  if (/Tổng cung WPT/.test(error.message)) return 'NO_CIRCULATING_SUPPLY';
  return 'PERIOD_STATE';
}

async function decideApproval(
  ctx: ChainContext,
  period: DistributionPeriodRecord,
): Promise<DistributionPeriodRecord> {
  if (period.status === 'OPENING' || period.approvalStatus !== null || period.expectedAmount === null) {
    return period;
  }
  const matches = BigInt(period.totalAmount) === BigInt(period.expectedAmount);
  const decided = await ctx.store.setApproval({
    id: period.id,
    from: null,
    approvalStatus: matches ? 'APPROVED' : 'AMOUNT_CHANGED',
    approvedAmount: matches ? period.totalAmount : null,
  });
  if (!decided) return (await ctx.store.findPeriod(period.id)) ?? period;
  await ctx.txnStore.appendAudit({
    actorRole: ctx.role,
    action: 'distribution:approve',
    target: period.periodKey,
    outcome: matches ? 'SUCCESS' : 'FAILURE',
    detail: matches
      ? `kỳ ${period.id} APPROVED: số trên chuỗi ${period.totalAmount} VNDB đúng số ${period.approvedBy} ` +
        `đã duyệt; sang chốt kỳ vault rồi chia`
      : `kỳ ${period.id} AMOUNT_CHANGED: ${period.approvedBy} duyệt ${period.expectedAmount} VNDB nhưng ` +
        `kỳ trên chuỗi lấy ${period.totalAmount} VNDB (tiền vào quỹ trong lúc mở kỳ). Không chốt vault, ` +
        `không gửi lô; chờ Kiểm soát viên duyệt lại số thực tế.`,
    chain: ctx.chain,
  });
  return decided;
}

async function finishOpening(
  ctx: ChainContext,
  period: DistributionPeriodRecord,
  found: ChainDistribution,
  how: string,
): Promise<DistributionPeriodRecord> {
  const completed =
    (await ctx.store.completeOpening({
      id: period.id,
      distributionId: found.distributionId,
      distributorAddress: found.distributor,
      snapshotId: found.snapshotId,
      totalAmount: found.amount.toString(),
      totalSupplyAt: found.totalSupplyAt.toString(),
    })) ??
    (await ctx.store.findPeriod(period.id)) ??
    period;

  await auditOpening(
    ctx,
    period.periodKey,
    'SUCCESS',
    `mở kỳ ${period.id} (${how}): kỳ trên chuỗi ${found.distributionId} của ${found.distributor}, ` +
      `snapshot ${found.snapshotId}, tổng tiền ${found.amount} VNDB, tổng cung ${found.totalSupplyAt} WPT`,
  );

  return decideApproval(ctx, completed);
}

export async function driveOpening(
  ctx: ChainContext,
  period: DistributionPeriodRecord,
  mode: 'send' | 'recover',
): Promise<Result<DistributionPeriodRecord>> {
  const { chain, ledger, store, txnStore } = ctx;
  const key = period.periodKey;

  if (mode === 'recover') {
    const existing = await ledger.findDistribution(key);
    if (existing) return ok(await finishOpening(ctx, period, existing, 'phục hồi từ chuỗi'));
  }

  let tx: TxResult;
  try {
    tx = await ledger.openDistribution(key);
  } catch (error) {
    const found = await ledger.findDistribution(key);
    if (found) return ok(await finishOpening(ctx, period, found, 'kỳ đã có trên chuỗi'));
    if (error instanceof LedgerError && error.reverted) {
      await store.deleteOpeningPeriod(period.id);
      const reason =
        `Chuỗi từ chối mở kỳ "${key}": ${error.message} Đã bỏ bản giữ chỗ; mã kỳ dùng lại được ` +
        `khi đủ điều kiện.`;
      await auditOpening(ctx, key, 'FAILURE', reason);
      return err(openRejectedCode(error), reason);
    }
    const reason =
      `Chưa xác định được kỳ "${key}" đã lên chuỗi hay chưa (${
        error instanceof Error ? error.message : 'lỗi không xác định'
      }). Giữ kỳ ở OPENING; phục hồi bằng recoverOpeningPeriod hoặc vòng sau của tiến trình tự động.`;
    await auditOpening(ctx, key, 'FAILURE', reason);
    return err('PERIOD_STATE', reason);
  }

  await store.setOpenTxHash({ id: period.id, openTxHash: tx.txHash });
  const savedTxn = await txnStore.saveTxn({
    chain,
    operation: 'distribution-open',
    txHash: tx.txHash,
    status: tx.status,
    fromWallet: null,
    toWallet: null,
    amount: null,
    reason: `mở kỳ chia ${key} từ phần chưa phân bổ`,
    actorRole: ctx.role,
    actorAddress: null,
  });
  const receipt = await ledger.waitReceipt(tx.txHash, receiptTimeoutFor(chain));
  await txnStore.updateTxnStatus(savedTxn.id, receipt.status, receipt.reason);

  const found = await ledger.findDistribution(key);
  if (found) return ok(await finishOpening(ctx, period, found, `tx ${tx.txHash}`));

  if (receipt.status === 'FAILED') {
    await store.deleteOpeningPeriod(period.id);
    const reason =
      `Giao dịch mở kỳ "${key}" bị revert (${tx.txHash}) và chuỗi không có kỳ mang nhãn này. ` +
      `Đã bỏ bản giữ chỗ.`;
    await auditOpening(ctx, key, 'FAILURE', reason);
    return err('PERIOD_STATE', reason);
  }
  const reason =
    `Kỳ "${key}" đang mở trên chuỗi (tx ${tx.txHash}, ${receipt.status}) nhưng chưa đọc được kỳ. ` +
    `Giữ OPENING; phục hồi bằng recoverOpeningPeriod hoặc vòng sau của tiến trình tự động.`;
  await auditOpening(ctx, key, 'FAILURE', reason);
  return err('PERIOD_STATE', reason);
}

export async function openPeriod(input: unknown): Promise<Result<DistributionPeriodView>> {
  const parsed = openPeriodSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, periodKey } = parsed.data;

  const txnStore = getStore();
  const store = getDistributionStore();

  try {
    const role = await authorize('distribution:snapshot', periodKey, chain);
    const recallPhase = await readRecallPhase(chain);
    if (recallPhase.kind === 'FROZEN' || recallPhase.kind === 'CLOSED') {
      return err('PERIOD_STATE', 'Dự án đang thu hồi hoặc đã đóng; không thể mở kỳ chia lợi nhuận mới.');
    }
    const ledger = getLedger(chain);
    const ctx: ChainContext = { chain, ledger, store, txnStore, role, actor: await currentActorId(role) };

    const existing = await store.findPeriodByKey(periodKey);
    if (existing) {
      const reason =
        existing.status === 'OPENING'
          ? `Kỳ "${periodKey}" đang mở trên chuỗi; dùng recoverOpeningPeriod để hoàn tất.`
          : `Kỳ "${periodKey}" đã được mở. Mỗi mã kỳ chỉ mở được một lần.`;
      await auditOpening(ctx, periodKey, 'FAILURE', reason);
      return err('PERIOD_STATE', reason);
    }

    if ((await ledger.unallocatedProfit()) === 0n) {
      const reason =
        `Quỹ chia lợi nhuận không có VNDB chưa phân bổ nên không mở được kỳ "${periodKey}" ` +
        `(phần các kỳ trước còn nợ không tính). SPV phải nạp VNDB vào quỹ trước khi mở kỳ.`;
      await auditOpening(ctx, periodKey, 'FAILURE', reason);
      return err('INSUFFICIENT_PROFIT_POOL', reason);
    }

    if ((await ledger.tokenInfo()).totalSupply === 0n) {
      const reason =
        `Tổng cung WPT bằng 0: không có quyền nào để chia, nên kỳ "${periodKey}" không được mở. ` +
        `Phát hành nguồn cung và bán cho nhà đầu tư trước.`;
      await auditOpening(ctx, periodKey, 'FAILURE', reason);
      return err('NO_CIRCULATING_SUPPLY', reason);
    }

    let reserved: DistributionPeriodRecord;
    try {
      reserved = await store.reservePeriod({ periodKey, chain });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        const reason = error.columns.includes('activeChain')
          ? `Chain "${chain}" đang có kỳ chia hoạt động; mỗi chain tối đa một kỳ hoạt động.`
          : `Kỳ "${periodKey}" vừa được một tiến trình khác mở. Không mở kỳ thứ hai cùng mã.`;
        await auditOpening(ctx, periodKey, 'FAILURE', reason);
        return err('PERIOD_STATE', reason);
      }
      throw error;
    }

    const opened = await driveOpening(ctx, reserved, 'send');
    return opened.ok ? ok(toPeriodView(opened.data)) : opened;
  } catch (error) {
    return toResult(error);
  }
}

export async function recoverOpeningPeriod(input: unknown): Promise<Result<DistributionPeriodView>> {
  const parsed = openPeriodSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, periodKey } = parsed.data;
  try {
    const role = await authorize('distribution:snapshot', periodKey, chain);
    const store = getDistributionStore();
    const found = await findPeriodOnChain(store, chain, { periodKey });
    if (!isPeriod(found)) return found;
    if (found.status !== 'OPENING') return ok(toPeriodView(found));
    const ctx = chainContext(chain, role, await currentActorId(role));
    const result = await driveOpening(ctx, found, 'recover');
    return result.ok ? ok(toPeriodView(result.data)) : result;
  } catch (error) {
    return toResult(error);
  }
}

export type VaultSyncOutcome = 'NOT_APPLICABLE' | 'WAITING' | 'SENT_PENDING' | 'DONE' | 'CONFLICT';

async function auditVault(
  ctx: ChainContext,
  period: DistributionPeriodRecord,
  outcome: 'SUCCESS' | 'FAILURE',
  detail: string,
): Promise<void> {
  await auditOpening(ctx, period.periodKey, outcome, `vault kỳ ${period.vaultPeriodRef}: ${detail}`);
}

async function reconcileVaultClose(
  ctx: ChainContext,
  periodId: string,
): Promise<VaultSyncOutcome | null> {
  const current = await ctx.store.findPeriod(periodId);
  if (!current?.vaultCloseStatus || current.vaultPeriodRef === null) return null;
  if (current.vaultCloseStatus === 'DONE') return 'DONE';
  const wasConflict = current.vaultCloseStatus === 'CONFLICT';

  const close = await ctx.ledger.findVaultPeriodClose(
    BigInt(current.vaultPeriodRef),
    current.vaultCloseTxHash ?? undefined,
  );
  if (!close) return wasConflict ? 'CONFLICT' : null;

  const matches = close.distributedPrev === BigInt(current.totalAmount);
  if (wasConflict && !matches) return 'CONFLICT';
  const to = matches ? 'DONE' : 'CONFLICT';
  const moved = await ctx.store.transitionVaultClose({
    id: current.id,
    from: current.vaultCloseStatus,
    to,
    txHash: close.txHash,
  });
  if (!moved) {
    const latest = (await ctx.store.findPeriod(periodId))?.vaultCloseStatus;
    return latest === 'DONE' || latest === 'CONFLICT' ? latest : null;
  }
  await auditVault(
    ctx,
    moved,
    matches ? 'SUCCESS' : 'FAILURE',
    matches
      ? `đã chốt ${close.distributedPrev} VNDB, tx ${close.txHash}`
      : `CONFLICT: mã kỳ đã bị chốt với ${close.distributedPrev} VNDB (tx ${close.txHash}), kỳ chia ` +
          `có ${current.totalAmount} VNDB. Dừng, không gửi thêm; cần xử lý tay.`,
  );
  return to;
}

async function syncVaultClose(
  ctx: ChainContext,
  period: DistributionPeriodRecord,
): Promise<VaultSyncOutcome> {
  const { ledger, store } = ctx;
  if (period.distributionId === null) return 'NOT_APPLICABLE';
  if (period.vaultCloseStatus === 'DONE') return 'DONE';
  if (period.vaultCloseStatus === 'CONFLICT') return (await reconcileVaultClose(ctx, period.id)) ?? 'CONFLICT';
  const vault = await ledger.vaultStatus();
  if (!vault) return 'NOT_APPLICABLE';

  let current = period;
  if (current.vaultCloseStatus === null) {
    const reserved = await store.reserveVaultClose({
      id: current.id,
      vaultPeriodRef: Number(vault.lastPeriodRef + 1n),
    });
    current = reserved ?? (await store.findPeriod(current.id)) ?? current;
    if (current.vaultCloseStatus === null) return 'WAITING';
  }

  const reconciled = await reconcileVaultClose(ctx, current.id);
  if (reconciled) return reconciled;

  const ref = BigInt(current.vaultPeriodRef!);
  const last = (await ledger.vaultStatus())?.lastPeriodRef ?? 0n;
  if (last !== ref - 1n) {
    const settled = await reconcileVaultClose(ctx, current.id);
    if (settled) return settled;
    const moved = await store.transitionVaultClose({
      id: current.id,
      from: current.vaultCloseStatus!,
      to: 'CONFLICT',
    });
    if (moved) {
      await auditVault(
        ctx,
        moved,
        'FAILURE',
        `CONFLICT: vault đang ở kỳ ${last}, không chốt được kỳ ${ref} đã giữ chỗ. Cần xử lý tay.`,
      );
    }
    return 'CONFLICT';
  }

  if (current.vaultCloseStatus === 'SENT' && current.vaultCloseTxHash) {
    const prior = await ledger.waitReceipt(current.vaultCloseTxHash, RECHECK_RECEIPT_TIMEOUT_MS);
    if (prior.status !== 'FAILED') {
      return (await reconcileVaultClose(ctx, current.id)) ?? 'SENT_PENDING';
    }
  }

  const claimed = await store.transitionVaultClose({
    id: current.id,
    from: current.vaultCloseStatus!,
    expectedTxHash: current.vaultCloseTxHash,
    to: 'SENT',
    txHash: null,
  });
  if (!claimed) return 'WAITING';

  let tx: TxResult;
  try {
    tx = await ledger.closeVaultPeriod(ref, BigInt(current.totalAmount));
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Lỗi không xác định.';
    await auditVault(ctx, claimed, 'FAILURE', `gửi closePeriod lỗi: ${reason}`);
    return (await reconcileVaultClose(ctx, current.id)) ?? 'WAITING';
  }
  await store.transitionVaultClose({
    id: current.id,
    from: 'SENT',
    expectedTxHash: null,
    to: 'SENT',
    txHash: tx.txHash,
  });
  const savedTxn = await ctx.txnStore.saveTxn({
    chain: ctx.chain,
    operation: 'vault-close-period',
    txHash: tx.txHash,
    status: tx.status,
    fromWallet: null,
    toWallet: null,
    amount: current.totalAmount,
    reason: `chốt kỳ vault ${ref} theo kỳ chia ${current.periodKey}`,
    actorRole: ctx.role,
    actorAddress: null,
  });
  const receipt = await ledger.waitReceipt(tx.txHash, receiptTimeoutFor(ctx.chain));
  await ctx.txnStore.updateTxnStatus(savedTxn.id, receipt.status, receipt.reason);
  return (await reconcileVaultClose(ctx, current.id)) ?? 'SENT_PENDING';
}

const mayCloseVault = (period: DistributionPeriodRecord) =>
  period.approvalStatus === 'APPROVED' || !isActivePeriodStatus(period.status);

export async function reconcileChainPeriods(
  chain: ChainKey,
  role: Role,
  actor: string,
): Promise<{ recovered: number; stillOpening: number; vault: VaultSyncOutcome[]; errors: string[] }> {
  const store = getDistributionStore();
  const ctx = chainContext(chain, role, actor);
  const errors: string[] = [];
  let recovered = 0;
  let stillOpening = 0;

  const opening = await store.listPeriods({ chain, status: 'OPENING', limit: MAX_RECIPIENT_SCAN });
  for (const period of opening) {
    const result = await driveOpening(ctx, period, 'recover');
    if (result.ok) recovered += 1;
    else {
      errors.push(result.error);
      if ((await store.findPeriod(period.id))?.status === 'OPENING') stillOpening += 1;
    }
  }

  const vault: VaultSyncOutcome[] = [];
  const periods = await store.listPeriods({ chain, limit: MAX_RECIPIENT_SCAN });
  const pending = periods
    .filter((period) => period.distributionId !== null)
    .filter((period) => period.vaultCloseStatus !== 'DONE' && period.vaultCloseStatus !== 'CONFLICT')
    .sort((a, b) => a.openedAt.localeCompare(b.openedAt) || a.id.localeCompare(b.id));
  for (const period of pending) {
    if (!mayCloseVault(period)) break;
    try {
      const outcome = await syncVaultClose(ctx, period);
      vault.push(outcome);
      if (outcome !== 'DONE' && outcome !== 'NOT_APPLICABLE') break;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Lỗi không xác định khi đẩy vault.');
      break;
    }
  }
  return { recovered, stillOpening, vault, errors };
}

export async function previewDistribution(
  input: unknown,
): Promise<Result<DistributionPreviewView>> {
  const parsed = distributionPeriodSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, periodId } = parsed.data;

  try {
    assertCan(await currentRole(), 'distribution:execute');

    const found = await findPeriodOnChain(getDistributionStore(), chain, { periodId });
    if (!isPeriod(found)) return found;

    const ledger = getLedger(chain);
    const recipients = await collectRecipients(chain, ledger);
    if (recipients.truncated) return truncatedError();

    const allocations = await allocate(ledger, found, recipients.wallets);
    const allocated = sumAmount(allocations);
    const dust = BigInt(found.totalAmount) - allocated;

    return ok({
      period: toPeriodView(found),
      allocations,
      allocated: allocated.toString(),
      dust: dust.toString(),
      dustWallet: await readDistributionDustWallet(),
    });
  } catch (error) {
    return toResult(error);
  }
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function markBatch(
  store: IDistributionStore,
  periodId: string,
  rows: readonly DistributionPayoutRecord[],
  patch: { status: DistributionPayoutStatus; txHash?: string | null; batchNo?: number | null },
): Promise<void> {
  for (const row of rows) {
    await store.markPayout({ periodId, investorWallet: row.investorWallet, ...patch });
  }
}

async function auditDistribution(
  txnStore: ITxnStore,
  period: DistributionPeriodRecord,
  actorRole: Role,
  outcome: 'SUCCESS' | 'FAILURE',
  detail: string,
): Promise<void> {
  await txnStore.appendAudit({
    actorRole,
    action: 'distribution:execute',
    target: period.periodKey,
    outcome,
    detail: `kỳ ${period.id}: ${detail}`,
    chain: period.chain,
  });
}

async function readChainPeriod(
  ledger: ILedgerPort,
  period: DistributionPeriodRecord,
): Promise<ChainDistribution | Result<never>> {
  const state = await ledger.distributionState(period.distributionId ?? period.snapshotId);
  if (
    period.distributorAddress &&
    period.distributorAddress.toLowerCase() !== state.distributor.toLowerCase()
  ) {
    return err(
      'PERIOD_STATE',
      `Kỳ "${period.periodKey}" thuộc hợp đồng cũ ${period.distributorAddress}, hợp đồng chia hiện ` +
        `hành là ${state.distributor}. Không đọc kỳ cùng số của hợp đồng mới.`,
    );
  }
  if (state.snapshotId !== period.snapshotId) {
    return err(
      'PERIOD_STATE',
      `Kỳ "${period.periodKey}" ghi ảnh chụp ${period.snapshotId} nhưng kỳ trên chuỗi ` +
        `${state.distributionId} dùng ảnh chụp ${state.snapshotId}: sổ và chuỗi không khớp.`,
    );
  }
  return state;
}

const isChainPeriod = (value: ChainDistribution | Result<never>): value is ChainDistribution =>
  'distributor' in value;

async function reconcilePaid(
  ledger: ILedgerPort,
  store: IDistributionStore,
  periodId: string,
  distributionId: number,
  rows: readonly DistributionPayoutRecord[],
): Promise<number> {
  let count = 0;
  for (const row of rows) {
    if (!isPayable(row) || BigInt(row.amount) === 0n) continue;
    if (await ledger.isDistributionPaid(distributionId, row.investorWallet)) {
      await store.markPayout({ periodId, investorWallet: row.investorWallet, status: 'PAID' });
      count += 1;
    }
  }
  return count;
}

export async function distributePeriod(input: unknown): Promise<Result<DistributionRunView>> {
  const parsed = distributionPeriodSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, periodId } = parsed.data;
  try {
    const role = await authorize('distribution:execute', periodId, chain);
    return await runDistributionRound(chainContext(chain, role, await currentActorId(role)), periodId);
  } catch (error) {
    return toResult(error);
  }
}

export async function runDistributionRound(
  ctx: ChainContext,
  periodId: string,
): Promise<Result<DistributionRunView>> {
  const { chain, ledger, store, txnStore, role } = ctx;

  try {
    const found = await findPeriodOnChain(store, chain, { periodId });
    if (!isPeriod(found)) return found;
    let period = found;

    const ended: Partial<Record<DistributionPeriodRecord['status'], string>> = {
      OPENING:
        `Kỳ "${period.periodKey}" đang mở trên chuỗi, chưa có số liệu để chia. ` +
        `Chạy recoverOpeningPeriod (hoặc chờ vòng sau của tiến trình tự động) trước.`,
      COMPLETED:
        `Kỳ "${period.periodKey}" đã hoàn tất lúc ${period.completedAt}; không còn hồ sơ nào ` +
        `phải chi. Không chia lần thứ hai.`,
      CLOSED:
        `Kỳ "${period.periodKey}" đã đóng trên chuỗi; phần chưa trả đã về quỹ chưa phân bổ.`,
    };
    const stop = ended[period.status];
    if (stop) {
      await auditDistribution(txnStore, period, role, 'FAILURE', stop);
      return err('PERIOD_STATE', stop);
    }

    if (period.approvalStatus !== 'APPROVED') {
      const reason =
        period.approvalStatus === 'AMOUNT_CHANGED'
          ? `Kỳ "${period.periodKey}" lấy ${period.totalAmount} VNDB trên chuỗi, khác số đã duyệt ` +
            `${period.expectedAmount} VNDB. Không chia; Kiểm soát viên phải duyệt lại số thực tế.`
          : `Kỳ "${period.periodKey}" chưa có lần duyệt nào của Kiểm soát viên cho đúng số trên chuỗi ` +
            `(${period.totalAmount} VNDB). Không chia cho tới khi Kiểm soát viên duyệt lại số đó.`;
      await auditDistribution(txnStore, period, role, 'FAILURE', reason);
      return err('PERIOD_STATE', reason);
    }

    const chainPeriod = await readChainPeriod(ledger, period);
    if (!isChainPeriod(chainPeriod)) {
      await auditDistribution(txnStore, period, role, 'FAILURE', chainPeriod.ok ? '' : chainPeriod.error);
      return chainPeriod;
    }
    const distributionId = chainPeriod.distributionId;
    const batchSize = await readDistributionBatchSize();
    const maxBatches = await readDistributionMaxBatchesPerRun();
    const dustWallet = await readDistributionDustWallet();

    const vault = await syncVaultClose(ctx, period);
    if (vault !== 'DONE' && vault !== 'NOT_APPLICABLE') {
      const why =
        vault === 'CONFLICT'
          ? 'kỳ vault CONFLICT, cần xử lý tay; khoá chia cho tới khi xử lý xong'
          : `chốt kỳ vault chưa xong (${vault}); lượt sau đối soát rồi đi tiếp`;
      await auditDistribution(txnStore, period, role, 'FAILURE', `${why}; không gửi lô nào`);
      const rows = await store.listPayouts({ periodId: period.id, limit: MAX_RECIPIENT_SCAN });
      return ok({
        period: toPeriodView((await store.findPeriod(period.id)) ?? period),
        batchSize,
        maxBatches,
        batches: 0,
        paid: 0,
        failed: 0,
        zero: 0,
        reconciled: 0,
        expired: 0,
        vault,
        outstanding: rows.filter(isPayable).length,
        paidAmount: sumAmount(rows.filter((row) => row.status === 'PAID')).toString(),
        dust: (BigInt(period.totalAmount) - sumAmount(rows)).toString(),
        dustWallet,
      });
    }
    period = (await store.findPeriod(period.id)) ?? period;

    const recipients = await collectRecipients(chain, ledger);
    if (recipients.truncated) return truncatedError();

    const before = await store.listPayouts({ periodId: period.id, limit: MAX_RECIPIENT_SCAN });
    const known = new Set(before.map((row) => row.investorWallet.toLowerCase()));
    const missing = recipients.wallets.filter((wallet) => !known.has(wallet.toLowerCase()));

    if (missing.length > 0) {
      const allocations = await allocate(ledger, period, missing);
      for (const rows of chunk(allocations, MAX_BULK_ROWS)) {
        await store.createPayouts({ periodId: period.id, rows });
      }
    }

    const listed = await store.listPayouts({ periodId: period.id, limit: MAX_RECIPIENT_SCAN });
    const zeroRows = listed.filter((row) => isPayable(row) && BigInt(row.amount) === 0n);
    if (zeroRows.length > 0) {
      await markBatch(store, period.id, zeroRows, { status: 'PAID' });
    }
    const reconciled = await reconcilePaid(ledger, store, period.id, distributionId, listed);

    if (chainPeriod.closed || chainPeriod.expired) {
      const rows = await store.listPayouts({ periodId: period.id, limit: MAX_RECIPIENT_SCAN });
      const unpaid = rows.filter(isPayable);
      await markBatch(store, period.id, unpaid, { status: 'EXPIRED' });
      const anyExpired = rows.some((row) => row.status === 'EXPIRED') || unpaid.length > 0;
      const nextStatus = anyExpired ? (chainPeriod.closed ? 'CLOSED' : 'EXPIRED') : 'COMPLETED';
      period =
        (await store.setPeriodStatus({
          id: period.id,
          status: nextStatus,
          completedAt: new Date().toISOString(),
        })) ?? period;
      const after = await store.listPayouts({ periodId: period.id, limit: MAX_RECIPIENT_SCAN });
      const allocated = sumAmount(after);
      await auditDistribution(
        txnStore,
        period,
        role,
        'SUCCESS',
        `kỳ trên chuỗi ${distributionId} ${chainPeriod.closed ? 'đã đóng' : 'đã hết hạn nhận'}: ` +
          `${reconciled} hồ sơ đối soát từ chuỗi, ${unpaid.length} hồ sơ chưa nhận chuyển EXPIRED ` +
          `(không ghi PAID), không gửi lô; trạng thái kỳ ${period.status}`,
      );
      return ok({
        period: toPeriodView(period),
        batchSize,
        maxBatches,
        batches: 0,
        paid: 0,
        failed: 0,
        zero: zeroRows.length,
        reconciled,
        expired: unpaid.length,
        vault,
        outstanding: 0,
        paidAmount: sumAmount(after.filter((row) => row.status === 'PAID')).toString(),
        dust: (BigInt(period.totalAmount) - allocated).toString(),
        dustWallet,
      });
    }

    const rows = await store.listPayouts({ periodId: period.id, limit: MAX_RECIPIENT_SCAN });
    const toPay = rows.filter((row) => isPayable(row) && BigInt(row.amount) > 0n);

    if (toPay.length > 0 && period.status === 'OPEN') {
      period = (await store.setPeriodStatus({ id: period.id, status: 'DISTRIBUTING' })) ?? period;
    }

    const lastBatchNo = rows.reduce((max, row) => Math.max(max, row.batchNo ?? 0), 0);
    let paid = 0;
    let failed = 0;
    let batches = 0;

    const settleFailedGroup = async (group: readonly DistributionPayoutRecord[], batchNo: number) => {
      const confirmedPaid: DistributionPayoutRecord[] = [];
      const notPaid: DistributionPayoutRecord[] = [];
      for (const row of group) {
        if (await ledger.isDistributionPaid(distributionId, row.investorWallet)) confirmedPaid.push(row);
        else notPaid.push(row);
      }
      if (confirmedPaid.length > 0) await markBatch(store, period.id, confirmedPaid, { status: 'PAID', batchNo });
      if (notPaid.length > 0) await markBatch(store, period.id, notPaid, { status: 'FAILED', batchNo });
      paid += confirmedPaid.length;
      failed += notPaid.length;
      return { confirmedPaid: confirmedPaid.length, notPaid: notPaid.length };
    };

    for (const [index, group] of chunk(toPay, batchSize).entries()) {
      if (batches >= maxBatches) break;

      const batchNo = lastBatchNo + index + 1;
      const groupAmount = sumAmount(group);
      batches += 1;

      let pending;
      try {
        pending = await ledger.distributeBatch(
          distributionId,
          group.map((row) => row.investorWallet),
        );
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Lỗi không xác định khi gửi lô.';
        const result = await settleFailedGroup(group, batchNo);
        await auditDistribution(
          txnStore,
          period,
          role,
          'FAILURE',
          `lô ${batchNo} (${group.length} ví, ${groupAmount} VNDB) gửi thất bại: ${reason}; ` +
            `đối soát từ chuỗi: ${result.confirmedPaid} đã nhận, ${result.notPaid} FAILED`,
        );
        continue;
      }

      await markBatch(store, period.id, group, {
        status: 'SENT',
        txHash: pending.txHash,
        batchNo,
      });
      const savedTxn = await txnStore.saveTxn({
        chain,
        operation: 'distribute',
        txHash: pending.txHash,
        status: pending.status,
        fromWallet: null,
        toWallet: null,
        amount: groupAmount.toString(),
        reason: `lô ${batchNo} kỳ ${period.periodKey}, ${group.length} ví`,
        actorRole: role,
        actorAddress: null,
      });

      const receipt = await ledger.waitReceipt(pending.txHash, receiptTimeoutFor(chain));
      await txnStore.updateTxnStatus(savedTxn.id, receipt.status, receipt.reason);

      if (receipt.status !== 'CONFIRMED') {
        const reason = receipt.reason ?? `Giao dịch lô kết thúc ở trạng thái ${receipt.status}.`;
        const result = await settleFailedGroup(group, batchNo);
        await auditDistribution(
          txnStore,
          period,
          role,
          'FAILURE',
          `lô ${batchNo} tx ${receipt.txHash} ${receipt.status}: ${reason}; ` +
            `đối soát từ chuỗi: ${result.confirmedPaid} đã nhận, ${result.notPaid} FAILED`,
        );
        continue;
      }

      await markBatch(store, period.id, group, {
        status: 'PAID',
        txHash: receipt.txHash,
        batchNo,
      });
      await auditDistribution(
        txnStore,
        period,
        role,
        'SUCCESS',
        `lô ${batchNo}: chia ${groupAmount} VNDB cho ${group.length} ví; tx ${receipt.txHash}`,
      );
      paid += group.length;
    }

    const after = await store.listPayouts({ periodId: period.id, limit: MAX_RECIPIENT_SCAN });
    const remaining = after.filter(isPayable);

    if (remaining.length === 0) {
      period =
        (await store.setPeriodStatus({
          id: period.id,
          status: 'COMPLETED',
          completedAt: new Date().toISOString(),
        })) ?? period;
    }

    const allocated = sumAmount(after);
    const dust = BigInt(period.totalAmount) - allocated;

    await auditDistribution(
      txnStore,
      period,
      role,
      'SUCCESS',
      `lượt chia xong: ${batches}/${maxBatches} lô (kích thước ${batchSize}), ${paid} hồ sơ ` +
        `đã chi, ${failed} thất bại, ${zeroRows.length} được chia 0, ${reconciled} đối soát từ ` +
        `chuỗi, còn ${remaining.length} phải chi; trạng thái kỳ ${period.status}; ` +
        `${dustNote(dust, dustWallet)}`,
    );

    return ok({
      period: toPeriodView(period),
      batchSize,
      maxBatches,
      batches,
      paid,
      failed,
      zero: zeroRows.length,
      reconciled,
      expired: 0,
      vault,
      outstanding: remaining.length,
      paidAmount: sumAmount(after.filter((row) => row.status === 'PAID')).toString(),
      dust: dust.toString(),
      dustWallet,
    });
  } catch (error) {
    return toResult(error);
  }
}

export async function getDistributionPeriod(
  input: unknown,
): Promise<Result<DistributionStatusView>> {
  const parsed = distributionPeriodQuerySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, periodId, periodKey } = parsed.data;

  try {
    assertCan(await currentRole(), 'reconcile:read');

    const store = getDistributionStore();
    const found = await findPeriodOnChain(store, chain, { periodId, periodKey });
    if (!isPeriod(found)) return found;

    const payouts = await store.listPayouts({
      periodId: found.id,
      limit: MAX_RECIPIENT_SCAN,
    });

    const payoutCounts: Record<string, number> = {};
    for (const payout of payouts) {
      payoutCounts[payout.status] = (payoutCounts[payout.status] ?? 0) + 1;
    }

    return ok({
      period: toPeriodView(found),
      payoutCounts,
      paidAmount: sumAmount(payouts.filter((p) => p.status === 'PAID')).toString(),
      outstanding: payouts.filter(isPayable).length,
    });
  } catch (error) {
    return toResult(error);
  }
}
