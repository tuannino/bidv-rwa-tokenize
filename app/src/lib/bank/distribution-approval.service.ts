import 'server-only';

import type { ChainKey } from '@bidv/shared';
import { formatAmount } from '@/lib/format';
import { getLedger } from '@/lib/ledger';
import { assertCan, can, type Role } from '@/lib/rbac';
import { currentActorId, currentRole } from '@/lib/rbac/session';
import { getDistributionStore, getKeeperStore, UniqueConstraintError } from '@/lib/store';
import type { DistributionPayoutRecord, DistributionPeriodRecord } from '@/lib/store';
import { readDistributionMinNewBalance } from '@/lib/store/config-values';
import { authorize, toResult } from './authorize';
import {
  chainContext,
  collectRecipients,
  driveOpening,
  findPeriodOnChain,
  isPayable,
  isPeriod,
  MAX_RECIPIENT_SCAN,
  reconcileChainPeriods,
  shareOf,
  toPeriodView,
  type ChainContext,
  type DistributionPeriodView,
  type DistributionRunView,
} from './distribution.service';
import {
  DISTRIBUTION_JOB_NAME,
  listDistributionRuns,
  runApprovedPeriod,
  type ApprovedRoundOutcome,
  type DistributionRunLogView,
} from './distribution-trigger.service';
import { err, ok, type ErrorCode, type Result } from './result';
import {
  approveDistributionSchema,
  distributionOverviewSchema,
  distributionPageSchema,
  distributionPeriodSchema,
  listDistributionPayoutsSchema,
  listDistributionPeriodsSchema,
  reapproveDistributionSchema,
} from './schemas';
import { readRecallPhase } from './recall.service';

async function recallBlocksDistribution(chain: ChainKey): Promise<string | null> {
  const phase = await readRecallPhase(chain);
  return phase.kind === 'FROZEN' || phase.kind === 'CLOSED'
    ? 'Dự án đang thu hồi hoặc đã đóng; không thể duyệt hay tiếp tục chia lợi nhuận.'
    : null;
}

export type DistributionApprovalOutcome =
  | ApprovedRoundOutcome
  | 'AMOUNT_CHANGED';

export interface DistributionApprovalView {
  outcome: DistributionApprovalOutcome;
  period: DistributionPeriodView;
  run: DistributionRunView | null;
  runNo: number;
  message: string;
}

export interface ForecastRow {
  wallet: string;
  balance: string;
  share: string;
  isVault: boolean;
}

export interface PayoutProgress {
  total: number;
  paid: number;
  sent: number;
  failed: number;
  expired: number;
  outstanding: number;
  paidAmount: string;
}

export interface ActivePeriodView {
  period: DistributionPeriodView;
  progress: PayoutProgress;
  pendingOnChain: boolean;
  nextAction: 'REAPPROVE' | 'CONTINUE' | 'MANUAL_REVIEW' | 'NONE';
  note: string;
}

export interface DistributionOverviewView {
  chain: ChainKey;
  supported: boolean;
  pool: {
    poolBalance: string;
    reservedBalance: string;
    unallocatedBalance: string;
    threshold: string;
  } | null;
  forecast: {
    rows: ForecastRow[];
    totalSupply: string;
    allocated: string;
    dust: string;
    truncated: boolean;
  } | null;
  active: ActivePeriodView | null;
  viewerCanApprove: boolean;
  approveBlockers: string[];
}

export interface DistributionHistoryRow {
  period: DistributionPeriodView;
  triggerSources: ('MANUAL' | 'KEEPER')[];
  runCount: number;
}

export interface PageView<T> {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface PayoutRowView {
  investorWallet: string;
  balanceAt: string;
  amount: string;
  status: DistributionPayoutRecord['status'];
  txHash: string | null;
  batchNo: number | null;
}

async function auditApproval(
  ctx: ChainContext,
  target: string | null,
  outcome: 'SUCCESS' | 'FAILURE',
  detail: string,
): Promise<void> {
  await ctx.txnStore.appendAudit({
    actorRole: ctx.role,
    action: 'distribution:approve',
    target,
    outcome,
    detail: `người thao tác ${ctx.actor}: ${detail}`,
    chain: ctx.chain,
  });
}

async function reject<T>(
  ctx: ChainContext,
  target: string | null,
  code: ErrorCode,
  reason: string,
): Promise<Result<T>> {
  await auditApproval(ctx, target, 'FAILURE', `từ chối, không gửi giao dịch: ${reason}`);
  return err(code, reason);
}

async function nextPeriodKey(chain: ChainKey, ledger: ChainContext['ledger'], now: Date): Promise<string> {
  const prefix = `${chain}:${now.toISOString().slice(0, 10)}-`;
  const periods = await getDistributionStore().listPeriods({ chain, limit: MAX_RECIPIENT_SCAN });
  let next = periods.filter((period) => period.periodKey.startsWith(prefix)).length + 1;
  while (await ledger.findDistribution(`${prefix}${String(next).padStart(2, '0')}`)) next += 1;
  return `${prefix}${String(next).padStart(2, '0')}`;
}

const unsupportedReason = (chain: ChainKey) =>
  `Chain "${chain}" không có vault thanh toán nên không hỗ trợ luồng chia đã duyệt.`;

async function approvalViewFromRound(
  ctx: ChainContext,
  period: DistributionPeriodRecord,
): Promise<Result<DistributionApprovalView>> {
  await reconcileChainPeriods(ctx.chain, ctx.role, ctx.actor);
  const round = await runApprovedPeriod(ctx, period, 'MANUAL');
  if (!round.ok) return round;
  const latest = (await ctx.store.findPeriod(period.id)) ?? period;
  return ok({
    outcome: round.data.outcome,
    period: toPeriodView(latest),
    run: round.data.run,
    runNo: round.data.runNo,
    message: round.data.message,
  });
}

function amountChangedView(period: DistributionPeriodRecord): DistributionApprovalView {
  return {
    outcome: 'AMOUNT_CHANGED',
    period: toPeriodView(period),
    run: null,
    runNo: 0,
    message:
      `Kỳ "${period.periodKey}" lấy ${formatAmount(period.totalAmount)} VNDB trên chuỗi, khác số đã duyệt ` +
      `${formatAmount(period.expectedAmount)} VNDB (tiền vào quỹ trong lúc mở kỳ). Không chốt vault, không chia; ` +
      `duyệt lại số thực tế để tiếp tục.`,
  };
}

export async function approveDistribution(input: unknown): Promise<Result<DistributionApprovalView>> {
  const parsed = approveDistributionSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain } = parsed.data;
  const expected = BigInt(parsed.data.expectedAmount);

  try {
    const role = await authorize('distribution:approve', null, chain);
    const recallBlock = await recallBlocksDistribution(chain);
    if (recallBlock) return err('PERIOD_STATE', recallBlock);
    const ctx = chainContext(chain, role, await currentActorId(role));
    const { ledger, store } = ctx;

    if (!(await ledger.vaultStatus())) {
      return reject(ctx, null, 'PERIOD_STATE', unsupportedReason(chain));
    }

    const unallocated = await ledger.unallocatedProfit();
    if (unallocated !== expected) {
      return reject(
        ctx,
        null,
        'PERIOD_STATE',
        `Số trong quỹ đã đổi, xem lại rồi duyệt: màn duyệt ${formatAmount(expected)} VNDB nhưng phần chưa phân ` +
          `bổ của quỹ hiện là ${formatAmount(unallocated)} VNDB.`,
      );
    }
    const threshold = await readDistributionMinNewBalance();
    if (expected < threshold) {
      return reject(
        ctx,
        null,
        'INSUFFICIENT_PROFIT_POOL',
        `Phần chưa phân bổ ${formatAmount(expected)} VNDB dưới ngưỡng ${formatAmount(threshold)} VNDB (distribution.min_new_balance).`,
      );
    }
    if ((await ledger.tokenInfo()).totalSupply === 0n) {
      return reject(ctx, null, 'NO_CIRCULATING_SUPPLY', 'Tổng cung WPT bằng 0: không có quyền nào để chia.');
    }

    const active = await store.findActivePeriod(chain);
    if (active) {
      return reject(
        ctx,
        active.periodKey,
        'PERIOD_STATE',
        `Đang có kỳ hoạt động "${active.periodKey}" (${active.status}) trên chain "${chain}". Tiếp tục ` +
          `hoặc duyệt lại kỳ đó trước khi duyệt kỳ mới.`,
      );
    }
    const recipients = await collectRecipients(chain, ledger);
    if (recipients.truncated) {
      return reject(
        ctx,
        null,
        'UNKNOWN',
        `Danh sách người nhận chạm giới hạn quét ${MAX_RECIPIENT_SCAN} ví nên không đầy đủ; không duyệt ` +
          `chia ở quy mô này khi chưa có Indexer.`,
      );
    }

    const periodKey = await nextPeriodKey(chain, ledger, new Date());
    let reserved: DistributionPeriodRecord;
    try {
      reserved = await store.reservePeriod({
        periodKey,
        chain,
        approval: { expectedAmount: expected.toString(), approvedBy: ctx.actor },
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        return reject(
          ctx,
          periodKey,
          'PERIOD_STATE',
          error.columns.includes('activeChain')
            ? `Đang có kỳ hoạt động trên chain "${chain}" (vừa được giữ chỗ bởi một lần duyệt hoặc tiến ` +
                `trình khác). Không mở kỳ thứ hai.`
            : `Mã kỳ "${periodKey}" vừa được một lần duyệt khác giữ chỗ. Tải lại rồi xem kỳ hoạt động.`,
        );
      }
      throw error;
    }
    await auditApproval(
      ctx,
      periodKey,
      'SUCCESS',
      `duyệt chia ${formatAmount(expected)} VNDB, giữ chỗ kỳ ${reserved.id} (${periodKey}), gửi mở kỳ trên chuỗi`,
    );

    const opened = await driveOpening(ctx, reserved, 'send');
    if (!opened.ok) return opened;
    const period = opened.data;

    if (period.approvalStatus === 'AMOUNT_CHANGED') return ok(amountChangedView(period));
    if (period.approvalStatus !== 'APPROVED') {
      return err('PERIOD_STATE', `Kỳ "${periodKey}" chưa có kết luận duyệt; bấm Tiếp tục để đối soát.`);
    }
    return await approvalViewFromRound(ctx, period);
  } catch (error) {
    return toResult(error);
  }
}

export async function reapproveDistribution(input: unknown): Promise<Result<DistributionApprovalView>> {
  const parsed = reapproveDistributionSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, periodId } = parsed.data;
  const amount = BigInt(parsed.data.amount);

  try {
    const role = await authorize('distribution:approve', periodId, chain);
    const recallBlock = await recallBlocksDistribution(chain);
    if (recallBlock) return err('PERIOD_STATE', recallBlock);
    const ctx = chainContext(chain, role, await currentActorId(role));

    const found = await findPeriodOnChain(ctx.store, chain, { periodId });
    if (!isPeriod(found)) return found;
    const key = found.periodKey;

    if (found.status === 'OPENING') {
      return reject(ctx, key, 'PERIOD_STATE', `Kỳ "${key}" đang mở trên chuỗi; bấm Tiếp tục để phục hồi trước.`);
    }
    if (found.status !== 'OPEN' && found.status !== 'DISTRIBUTING') {
      return reject(ctx, key, 'PERIOD_STATE', `Kỳ "${key}" đã kết thúc (${found.status}); không duyệt lại được.`);
    }
    if (found.approvalStatus === 'APPROVED') {
      return reject(ctx, key, 'PERIOD_STATE', `Kỳ "${key}" đã được duyệt; dùng Tiếp tục để chia nốt.`);
    }
    if (found.distributionId === null) {
      return reject(ctx, key, 'PERIOD_STATE', `Kỳ "${key}" không gắn với kỳ nào trên chuỗi; không duyệt được.`);
    }

    const onChain = (await ctx.ledger.distributionState(found.distributionId)).amount;
    if (amount !== onChain || onChain !== BigInt(found.totalAmount)) {
      return reject(
        ctx,
        key,
        'PERIOD_STATE',
        `Số duyệt lại phải bằng đúng số trên chuỗi của kỳ "${key}": chuỗi ${formatAmount(onChain)} VNDB, sổ ` +
          `${formatAmount(found.totalAmount)} VNDB, số duyệt lại ${formatAmount(amount)} VNDB.`,
      );
    }

    const approved = await ctx.store.setApproval({
      id: found.id,
      from: found.approvalStatus,
      approvalStatus: 'APPROVED',
      approvedAmount: amount.toString(),
      approvedBy: ctx.actor,
      approvedAt: new Date().toISOString(),
      reapprovedFrom: found.expectedAmount,
    });
    if (!approved) {
      return reject(ctx, key, 'PERIOD_STATE', `Kỳ "${key}" vừa đổi trạng thái duyệt; tải lại rồi xem.`);
    }
    await auditApproval(
      ctx,
      key,
      'SUCCESS',
      `duyệt lại kỳ ${found.id} APPROVED với số trên chuỗi ${formatAmount(amount)} VNDB` +
        (found.expectedAmount ? ` (số duyệt trước ${formatAmount(found.expectedAmount)} VNDB)` : ' (kỳ chưa từng được duyệt)'),
    );
    return await approvalViewFromRound(ctx, approved);
  } catch (error) {
    return toResult(error);
  }
}

export async function continueDistribution(input: unknown): Promise<Result<DistributionApprovalView>> {
  const parsed = distributionPeriodSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, periodId } = parsed.data;

  try {
    const role = await authorize('distribution:approve', periodId, chain);
    const recallBlock = await recallBlocksDistribution(chain);
    if (recallBlock) return err('PERIOD_STATE', recallBlock);
    const ctx = chainContext(chain, role, await currentActorId(role));

    const found = await findPeriodOnChain(ctx.store, chain, { periodId });
    if (!isPeriod(found)) return found;
    let period = found;

    if (period.status === 'OPENING') {
      const recovered = await driveOpening(ctx, period, 'recover');
      if (!recovered.ok) return recovered;
      period = recovered.data;
    }
    if (period.status !== 'OPEN' && period.status !== 'DISTRIBUTING') {
      return reject(ctx, period.periodKey, 'PERIOD_STATE', `Kỳ "${period.periodKey}" đã kết thúc (${period.status}).`);
    }
    if (period.approvalStatus === 'AMOUNT_CHANGED') return ok(amountChangedView(period));
    if (period.approvalStatus !== 'APPROVED') {
      return reject(
        ctx,
        period.periodKey,
        'PERIOD_STATE',
        `Kỳ "${period.periodKey}" chưa được duyệt đúng số trên chuỗi; duyệt lại số ${formatAmount(period.totalAmount)} VNDB trước.`,
      );
    }
    return await approvalViewFromRound(ctx, period);
  } catch (error) {
    return toResult(error);
  }
}

async function progressOf(periodId: string): Promise<PayoutProgress> {
  const rows = await getDistributionStore().listPayouts({ periodId, limit: MAX_RECIPIENT_SCAN });
  const count = (status: DistributionPayoutRecord['status']) => rows.filter((row) => row.status === status).length;
  return {
    total: rows.length,
    paid: count('PAID'),
    sent: count('SENT'),
    failed: count('FAILED'),
    expired: count('EXPIRED'),
    outstanding: rows.filter(isPayable).length,
    paidAmount: rows
      .filter((row) => row.status === 'PAID')
      .reduce((total, row) => total + BigInt(row.amount), 0n)
      .toString(),
  };
}

function describeActive(
  period: DistributionPeriodRecord,
  progress: PayoutProgress,
  conflictHealable = false,
): Pick<ActivePeriodView, 'nextAction' | 'note' | 'pendingOnChain'> {
  const pendingOnChain =
    (period.status === 'OPENING' && period.openTxHash !== null) ||
    period.vaultCloseStatus === 'SENT' ||
    progress.sent > 0;
  if (period.status === 'OPENING') {
    return {
      pendingOnChain,
      nextAction: 'CONTINUE',
      note: 'Kỳ đang mở trên chuỗi, chưa đọc được số thực tế. Tiếp tục để phục hồi.',
    };
  }
  if (period.approvalStatus === 'AMOUNT_CHANGED') {
    return {
      pendingOnChain,
      nextAction: 'REAPPROVE',
      note: `Số trên chuỗi ${formatAmount(period.totalAmount)} VNDB khác số đã duyệt ${formatAmount(period.expectedAmount)} VNDB. Không chia cho tới khi duyệt lại số thực tế.`,
    };
  }
  if (period.approvalStatus !== 'APPROVED') {
    return {
      pendingOnChain,
      nextAction: 'REAPPROVE',
      note: `Kỳ chưa có lần duyệt nào cho số trên chuỗi ${formatAmount(period.totalAmount)} VNDB. Duyệt lại số thực tế để chia.`,
    };
  }
  if (period.vaultCloseStatus === 'CONFLICT') {
    return conflictHealable
      ? {
          pendingOnChain,
          nextAction: 'CONTINUE',
          note: 'Kỳ vault CONFLICT nhưng sự kiện chốt trên chuỗi khớp số của kỳ. Tiếp tục để đối soát lại rồi chia.',
        }
      : { pendingOnChain, nextAction: 'MANUAL_REVIEW', note: 'Kỳ vault CONFLICT: cần xử lý tay, khoá chia.' };
  }
  if (period.vaultCloseStatus !== 'DONE') {
    return {
      pendingOnChain,
      nextAction: 'CONTINUE',
      note: `Đang chốt kỳ vault (${period.vaultCloseStatus ?? 'chưa giữ chỗ'}). Tiếp tục để đối soát rồi chia.`,
    };
  }
  return progress.outstanding > 0 || progress.total === 0
    ? { pendingOnChain, nextAction: 'CONTINUE', note: `Còn ${progress.outstanding} hồ sơ phải chi.` }
    : { pendingOnChain, nextAction: 'NONE', note: 'Không còn hồ sơ phải chi.' };
}

export async function getDistributionOverview(input: unknown): Promise<Result<DistributionOverviewView>> {
  const parsed = distributionOverviewSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain } = parsed.data;

  try {
    const role: Role = await currentRole();
    assertCan(role, 'reconcile:read');
    const ledger = getLedger(chain);
    const store = getDistributionStore();

    const supported = (await ledger.vaultStatus()) !== null;
    const viewerCanApprove = can(role, 'distribution:approve');
    if (!supported) {
      return ok({
        chain,
        supported,
        pool: null,
        forecast: null,
        active: null,
        viewerCanApprove,
        approveBlockers: [unsupportedReason(chain)],
      });
    }
    const poolBalance = await ledger.profitPoolBalance();
    const reservedBalance = await ledger.reservedProfit();
    const unallocated = await ledger.unallocatedProfit();
    const threshold = await readDistributionMinNewBalance();

    const recipients = await collectRecipients(chain, ledger);
    const vault = (await ledger.spvWallet())?.toLowerCase() ?? null;
    const totalSupply = (await ledger.tokenInfo()).totalSupply;
    const rows: ForecastRow[] = [];
    for (const wallet of recipients.wallets) {
      const balance = await ledger.balanceOf(wallet);
      rows.push({
        wallet,
        balance: balance.toString(),
        share: (totalSupply === 0n ? 0n : shareOf(unallocated, balance, totalSupply)).toString(),
        isVault: wallet.toLowerCase() === vault,
      });
    }
    const allocated = rows.reduce((total, row) => total + BigInt(row.share), 0n);

    const activeRecord = await store.findActivePeriod(chain);
    let active: ActivePeriodView | null = null;
    if (activeRecord) {
      const progress = await progressOf(activeRecord.id);
      let conflictHealable = false;
      if (activeRecord.vaultCloseStatus === 'CONFLICT' && activeRecord.vaultPeriodRef !== null) {
        const close = await ledger
          .findVaultPeriodClose(BigInt(activeRecord.vaultPeriodRef), activeRecord.vaultCloseTxHash ?? undefined)
          .catch(() => null);
        conflictHealable = close !== null && close.distributedPrev === BigInt(activeRecord.totalAmount);
      }
      active = {
        period: toPeriodView(activeRecord),
        progress,
        ...describeActive(activeRecord, progress, conflictHealable),
      };
    }

    const approveBlockers: string[] = [];
    if (activeRecord) approveBlockers.push(`Đang có kỳ hoạt động "${activeRecord.periodKey}".`);
    if (unallocated === 0n) approveBlockers.push('Quỹ không có phần chưa phân bổ.');
    else if (unallocated < threshold) {
      approveBlockers.push(`Phần chưa phân bổ ${formatAmount(unallocated)} VNDB dưới ngưỡng ${formatAmount(threshold)} VNDB.`);
    }
    if (totalSupply === 0n) approveBlockers.push('Tổng cung WPT bằng 0.');
    if (recipients.truncated) {
      approveBlockers.push(`Danh sách người nhận chạm giới hạn quét ${MAX_RECIPIENT_SCAN} ví, không đầy đủ.`);
    }

    return ok({
      chain,
      supported,
      pool: {
        poolBalance: poolBalance.toString(),
        reservedBalance: reservedBalance.toString(),
        unallocatedBalance: unallocated.toString(),
        threshold: threshold.toString(),
      },
      forecast: {
        rows,
        totalSupply: totalSupply.toString(),
        allocated: allocated.toString(),
        dust: (unallocated - allocated).toString(),
        truncated: recipients.truncated,
      },
      active,
      viewerCanApprove,
      approveBlockers,
    });
  } catch (error) {
    return toResult(error);
  }
}

export async function listDistributionPeriods(
  input: unknown,
): Promise<Result<PageView<DistributionHistoryRow>>> {
  const parsed = listDistributionPeriodsSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, page, pageSize } = parsed.data;

  try {
    assertCan(await currentRole(), 'reconcile:read');
    const store = getDistributionStore();
    const periods = await store.listPeriods({ chain, limit: pageSize, offset: (page - 1) * pageSize });
    const rows: DistributionHistoryRow[] = [];
    for (const period of periods) {
      const runs = await getKeeperStore().listRuns({
        jobName: DISTRIBUTION_JOB_NAME,
        periodKeyPrefix: `${period.periodKey}#`,
        limit: 200,
      });
      const sources: ('MANUAL' | 'KEEPER')[] = [];
      for (const run of [...runs].reverse()) {
        if (!sources.includes(run.triggerSource)) sources.push(run.triggerSource);
      }
      rows.push({ period: toPeriodView(period), triggerSources: sources, runCount: runs.length });
    }
    return ok({ rows, page, pageSize, total: await store.countPeriods({ chain }) });
  } catch (error) {
    return toResult(error);
  }
}

export async function listDistributionPayouts(input: unknown): Promise<Result<PageView<PayoutRowView>>> {
  const parsed = listDistributionPayoutsSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, periodId, page, pageSize } = parsed.data;

  try {
    assertCan(await currentRole(), 'reconcile:read');
    const store = getDistributionStore();
    const found = await findPeriodOnChain(store, chain, { periodId });
    if (!isPeriod(found)) return found;
    const payouts = await store.listPayouts({ periodId, limit: pageSize, offset: (page - 1) * pageSize });
    return ok({
      rows: payouts.map((row) => ({
        investorWallet: row.investorWallet,
        balanceAt: row.balanceAt,
        amount: row.amount,
        status: row.status,
        txHash: row.txHash,
        batchNo: row.batchNo,
      })),
      page,
      pageSize,
      total: await store.countPayouts({ periodId }),
    });
  } catch (error) {
    return toResult(error);
  }
}

export interface DistributionPageView {
  overview: Result<DistributionOverviewView>;
  periods: Result<PageView<DistributionHistoryRow>>;
  runs: Result<DistributionRunLogView[]>;
}

async function settle<T>(run: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await run();
  } catch (error) {
    return toResult(error);
  }
}

export async function getDistributionPage(input: unknown): Promise<Result<DistributionPageView>> {
  const parsed = distributionPageSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, page, pageSize, runLimit } = parsed.data;
  const [overview, periods, runs] = await Promise.all([
    settle(() => getDistributionOverview({ chain })),
    settle(() => listDistributionPeriods({ chain, page, pageSize })),
    settle(() => listDistributionRuns({ limit: runLimit })),
  ]);
  return ok({ overview, periods, runs });
}
