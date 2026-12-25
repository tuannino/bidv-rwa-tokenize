import 'server-only';

import type { ChainKey } from '@bidv/shared';
import { CONFIG_KEYS } from '@/lib/config/issue-terms';
import { getLedger } from '@/lib/ledger';
import { assertCan, type Role } from '@/lib/rbac';
import { currentActorId, currentRole } from '@/lib/rbac/session';
import {
  getConfigStore,
  getDistributionStore,
  getKeeperStore,
  getStore,
  UniqueConstraintError,
} from '@/lib/store';
import type {
  DistributionPeriodRecord,
  ITxnStore,
  KeeperRunRecord,
  KeeperTriggerSource,
} from '@/lib/store';
import {
  readDistributionMinNewBalance,
  readDistributionSettledBalance,
  readDistributionStuckAfterRuns,
} from '@/lib/store/config-values';
import { authorize, toResult } from './authorize';
import {
  chainContext,
  reconcileChainPeriods,
  runDistributionRound,
  type ChainContext,
  type DistributionRunView,
} from './distribution.service';
import { err, ok, type Result } from './result';
import { distributionCycleSchema, keeperRunQuerySchema } from './schemas';

export const DISTRIBUTION_JOB_NAME = 'distribution-trigger';

const RUN_KEY_SEPARATOR = '#';

const IDLE_RUN_PREFIX = 'idle';

const MAX_KEEPER_RUN_SCAN = 1_000;

export type DistributionCycleOutcome =
  | 'NO_NEW_FUNDS'
  | 'BELOW_MIN_NEW_BALANCE'
  | 'ALREADY_RUNNING'
  | 'DISTRIBUTED'
  | 'PARTIAL'
  | 'PERIOD_ENDED'
  | 'AWAITING_APPROVAL'
  | 'OPENING_PENDING'
  | 'VAULT_PENDING'
  | 'VAULT_CONFLICT';

export interface DistributionCycleView {
  chain: ChainKey;
  outcome: DistributionCycleOutcome;
  poolBalance: string;
  unallocatedBalance: string;
  reservedBalance: string;
  settledBalance: string;
  nextSettledBalance: string;
  runId: string | null;
  runNo: number;
  periodId: string | null;
  periodKey: string | null;
  batches: number;
  paid: number;
  failed: number;
  outstanding: number;
  stuck: boolean;
  message: string;
}

export interface DistributionRunLogView {
  id: string;
  periodKey: string | null;
  runNo: number;
  status: KeeperRunRecord['status'];
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  triggerSource: KeeperTriggerSource;
}

const runKeyOf = (periodKey: string, runNo: number): string =>
  `${periodKey}${RUN_KEY_SEPARATOR}${runNo}`;

const idleRunKey = (now: Date): string =>
  `${IDLE_RUN_PREFIX}${RUN_KEY_SEPARATOR}${now.toISOString()}`;

function parseRunKey(runKey: string): { periodKey: string | null; runNo: number } {
  const at = runKey.lastIndexOf(RUN_KEY_SEPARATOR);
  if (at <= 0) return { periodKey: null, runNo: 0 };

  const head = runKey.slice(0, at);
  const tail = runKey.slice(at + 1);
  if (head === IDLE_RUN_PREFIX) return { periodKey: null, runNo: 0 };

  const runNo = Number(tail);
  return { periodKey: head, runNo: Number.isInteger(runNo) && runNo > 0 ? runNo : 0 };
}

function scanLimitError<T>(what: string, limit: number): Result<T> {
  return err(
    'UNKNOWN',
    `${what} chạm giới hạn quét ${limit} dòng nên danh sách KHÔNG đầy đủ, và tiến trình tự ` +
      `động chia dừng lại. Quyết định dựa trên danh sách bị cắt sẽ sai âm thầm: số vòng đếm ` +
      `thiếu làm tiến trình tự chặn chính nó, còn số tiền còn phải chia đếm thiếu làm nó chia ` +
      `quá số có trong ví. Cần phân trang thật (Indexer) trước khi chạy ở quy mô này.`,
  );
}

const isResultError = (value: unknown): value is Result<never> =>
  typeof value === 'object' && value !== null && 'ok' in value && value.ok === false;

async function countRuns(periodKey: string): Promise<number | Result<never>> {
  const runs = await getKeeperStore().listRuns({
    jobName: DISTRIBUTION_JOB_NAME,
    limit: MAX_KEEPER_RUN_SCAN,
  });
  if (runs.length >= MAX_KEEPER_RUN_SCAN) {
    return scanLimitError('Lịch chạy tiến trình chia', MAX_KEEPER_RUN_SCAN);
  }

  const prefix = `${periodKey}${RUN_KEY_SEPARATOR}`;
  return runs.filter((run) => run.periodKey.startsWith(prefix)).length;
}

type Decision =
  | { kind: 'continue'; period: DistributionPeriodRecord }
  | {
      kind: 'idle';
      outcome: 'NO_NEW_FUNDS' | 'BELOW_MIN_NEW_BALANCE' | 'AWAITING_APPROVAL' | 'OPENING_PENDING';
      periodKey: string | null;
      message: string;
    };

async function decideCycle(chain: ChainKey, unallocated: bigint): Promise<Decision> {
  const active = await getDistributionStore().findActivePeriod(chain);
  if (active) {
    if (active.status === 'OPENING') {
      return {
        kind: 'idle',
        outcome: 'OPENING_PENDING',
        periodKey: active.periodKey,
        message:
          `Kỳ "${active.periodKey}" vẫn đang mở trên chuỗi sau bước dọn (chưa đọc được kỳ). ` +
          `Vòng sau phục hồi; không gửi gì thêm.`,
      };
    }
    if (active.approvalStatus === 'APPROVED') return { kind: 'continue', period: active };
    return {
      kind: 'idle',
      outcome: 'AWAITING_APPROVAL',
      periodKey: active.periodKey,
      message:
        active.approvalStatus === 'AMOUNT_CHANGED'
          ? `Kỳ "${active.periodKey}" lấy ${active.totalAmount} VNDB trên chuỗi, khác số đã duyệt ` +
            `${active.expectedAmount} VNDB. Chờ Kiểm soát viên duyệt lại; keeper không trả gì.`
          : `Kỳ "${active.periodKey}" chưa có lần duyệt nào của Kiểm soát viên. Chờ duyệt; keeper ` +
            `không trả gì.`,
    };
  }

  if (unallocated === 0n) {
    return {
      kind: 'idle',
      outcome: 'NO_NEW_FUNDS',
      periodKey: null,
      message: 'Quỹ chia lợi nhuận không có phần chưa phân bổ: không có tiền mới.',
    };
  }

  const minNewBalance = await readDistributionMinNewBalance();
  if (unallocated < minNewBalance) {
    return {
      kind: 'idle',
      outcome: 'BELOW_MIN_NEW_BALANCE',
      periodKey: null,
      message:
        `Quỹ chia lợi nhuận có ${unallocated} VNDB chưa phân bổ, chưa tới ngưỡng ` +
        `${minNewBalance} VNDB nên chưa đề nghị duyệt. Một kỳ chia tốn một ảnh chụp trên chuỗi ` +
        `cộng một giao dịch cho mỗi lô, không đáng cho vài đồng lẻ.`,
    };
  }

  return {
    kind: 'idle',
    outcome: 'AWAITING_APPROVAL',
    periodKey: null,
    message:
      `Quỹ chia lợi nhuận có ${unallocated} VNDB chưa phân bổ, từ ngưỡng ${minNewBalance} VNDB. ` +
      `Chờ Kiểm soát viên duyệt chia; keeper không tự mở kỳ.`,
  };
}

async function settleBalanceMark(run: DistributionRunView, role: Role): Promise<bigint> {
  const nextMark = BigInt(run.period.totalAmount) - BigInt(run.paidAmount);

  await getConfigStore().setConfig({
    key: CONFIG_KEYS.distributionLastSettledBalance,
    value: nextMark.toString(),
    type: 'bigint',
    changedBy: role,
    reason:
      `kỳ ${run.period.periodKey} hoàn tất: tổng ${run.period.totalAmount} VNDB, đã chi ` +
      `${run.paidAmount}, còn lại ${nextMark} là phần dư làm tròn`,
  });

  return nextMark;
}

async function auditCycle(
  txnStore: ITxnStore,
  role: Role,
  chain: ChainKey,
  target: string | null,
  outcome: 'SUCCESS' | 'FAILURE',
  detail: string,
): Promise<void> {
  await txnStore.appendAudit({
    actorRole: role,
    action: 'distribution:execute',
    target,
    outcome,
    detail,
    chain,
  });
}

async function closeRun(
  run: KeeperRunRecord | null,
  failed: boolean,
  error: string | null,
): Promise<void> {
  if (!run) return;
  await getKeeperStore().finishRun({
    id: run.id,
    status: failed ? 'FAILED' : 'SUCCESS',
    error: failed ? error : null,
  });
}

export type ApprovedRoundOutcome =
  | 'ALREADY_RUNNING'
  | 'VAULT_PENDING'
  | 'VAULT_CONFLICT'
  | 'DISTRIBUTED'
  | 'PARTIAL'
  | 'PERIOD_ENDED';

export interface ApprovedRoundView {
  outcome: ApprovedRoundOutcome;
  runId: string | null;
  runNo: number;
  run: DistributionRunView | null;
  stuck: boolean;
  nextSettledBalance: string;
  message: string;
}

export async function runApprovedPeriod(
  ctx: ChainContext,
  period: DistributionPeriodRecord,
  triggerSource: KeeperTriggerSource,
): Promise<Result<ApprovedRoundView>> {
  const { chain, role, txnStore } = ctx;
  const settledBalance = await readDistributionSettledBalance();
  const previousRuns = await countRuns(period.periodKey);
  if (isResultError(previousRuns)) return previousRuns;
  const runNo = previousRuns + 1;
  const runKey = runKeyOf(period.periodKey, runNo);
  const who = triggerSource === 'MANUAL' ? `Kiểm soát viên ${ctx.actor}` : 'tiến trình định kỳ';

  const claimed = await claimRun(runKey, triggerSource);
  if (!claimed) {
    return ok({
      outcome: 'ALREADY_RUNNING',
      runId: null,
      runNo,
      run: null,
      stuck: false,
      nextSettledBalance: settledBalance.toString(),
      message:
        `Một lượt khác đã giữ chỗ chạy "${runKey}". Lượt này dừng ngay và KHÔNG chia gì: hai lượt ` +
        `cùng chia một kỳ sẽ gửi cùng một lô hai lần.`,
    });
  }

  try {
    const distributed = await runDistributionRound(ctx, period.id);
    if (!distributed.ok) {
      await closeRun(claimed, true, distributed.error);
      return distributed;
    }
    const run = distributed.data;

    const ended = run.period.status === 'EXPIRED' || run.period.status === 'CLOSED';
    const vaultBlocked = run.vault !== 'DONE' && run.vault !== 'NOT_APPLICABLE' && !ended;
    const completed = !vaultBlocked && run.outstanding === 0;
    const nextSettled = completed && !ended ? await settleBalanceMark(run, role) : settledBalance;

    const stuckAfterRuns = await readDistributionStuckAfterRuns();
    const stuck = !completed && !ended && runNo >= stuckAfterRuns;

    const outcome: ApprovedRoundOutcome = ended
      ? 'PERIOD_ENDED'
      : run.vault === 'CONFLICT'
        ? 'VAULT_CONFLICT'
        : vaultBlocked
          ? 'VAULT_PENDING'
          : completed
            ? 'DISTRIBUTED'
            : 'PARTIAL';

    const key = period.periodKey;
    const message = {
      PERIOD_ENDED:
        `Kỳ "${key}" đã ${run.period.status === 'CLOSED' ? 'đóng' : 'hết hạn nhận'}`,
      VAULT_CONFLICT:
        `Kỳ "${key}": kỳ vault CONFLICT, cần xử lý tay`,
      VAULT_PENDING:
        `Kỳ "${key}": đang chốt kỳ vault (${run.vault})`,
      DISTRIBUTED:
        `Kỳ "${key}" hoàn tất`,
      PARTIAL:
        `Kỳ "${key}" chia dở ở vòng ${runNo}: ${run.batches}/${run.maxBatches} lô`,
      ALREADY_RUNNING: '',
    }[outcome];
    const stuckNote = stuck
      ? ` CẢNH BÁO: kỳ này đã qua ${runNo} vòng (ngưỡng ${stuckAfterRuns}) mà chưa chia xong. ` +
        `Hoặc lô đang lỗi lặp lại, hoặc số ví lớn hơn mức ` +
        `distribution.max_batches_per_run × distribution.batch_size dự tính. Cần người xem.`
      : '';
    const failed = stuck || outcome === 'VAULT_CONFLICT';

    await closeRun(claimed, failed, failed ? message + stuckNote : null);
    await auditCycle(
      txnStore,
      role,
      chain,
      runKey,
      failed ? 'FAILURE' : 'SUCCESS',
      `lượt chia (${who}): ${message}${stuckNote}`,
    );

    return ok({
      outcome,
      runId: claimed.id,
      runNo,
      run,
      stuck,
      nextSettledBalance: nextSettled.toString(),
      message: message + stuckNote,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Lỗi không xác định.';
    await closeRun(claimed, true, reason).catch(() => undefined);
    throw error;
  }
}

export async function runDistributionCycle(
  input: unknown,
): Promise<Result<DistributionCycleView>> {
  const parsed = distributionCycleSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain } = parsed.data;

  const txnStore = getStore();
  let claimed: KeeperRunRecord | null = null;

  try {
    const role = await authorize('distribution:execute', null, chain);
    const actor = await currentActorId(role);

    const housekeeping = await reconcileChainPeriods(chain, role, actor);
    if (housekeeping.recovered > 0 || housekeeping.errors.length > 0) {
      await auditCycle(
        txnStore,
        role,
        chain,
        null,
        housekeeping.errors.length > 0 ? 'FAILURE' : 'SUCCESS',
        `vòng chạy tự động, bước dọn: phục hồi ${housekeeping.recovered} kỳ OPENING, còn ` +
          `${housekeeping.stillOpening} kỳ đang mở; vault: ${housekeeping.vault.join(', ') || 'không có việc'}` +
          (housekeeping.errors.length > 0 ? `; lỗi: ${housekeeping.errors.join(' | ')}` : ''),
      );
    }

    const ledger = getLedger(chain);
    const poolBalance = await ledger.profitPoolBalance();
    const reservedBalance = await ledger.reservedProfit();
    const unallocatedBalance = await ledger.unallocatedProfit();
    const settledBalance = await readDistributionSettledBalance();

    const base = {
      chain,
      poolBalance: poolBalance.toString(),
      unallocatedBalance: unallocatedBalance.toString(),
      reservedBalance: reservedBalance.toString(),
      settledBalance: settledBalance.toString(),
      nextSettledBalance: settledBalance.toString(),
      runId: null as string | null,
      runNo: 0,
      periodId: null as string | null,
      periodKey: null as string | null,
      batches: 0,
      paid: 0,
      failed: 0,
      outstanding: 0,
      stuck: false,
    };

    if (poolBalance < reservedBalance) {
      const message =
        `Số dư quỹ chia lợi nhuận là ${poolBalance} VNDB, THẤP HƠN tổng dự trữ ${reservedBalance} ` +
        `VNDB mà các kỳ chưa đóng còn phải trả. Quỹ chỉ chuyển tiền ra qua chia cho người được ` +
        `chia, nên quỹ hụt nghĩa là tiền đã ra bằng đường khác (đốt VNDB trong quỹ). Dừng lại: ` +
        `chia tiếp sẽ để những ví ở lô sau không bao giờ nhận được. SPV phải nạp bù ` +
        `${reservedBalance - poolBalance} VNDB.`;
      const runKey = idleRunKey(new Date());
      claimed = await claimRun(runKey, 'KEEPER');
      if (!claimed) return ok(alreadyRunning(base, runKey));
      await closeRun(claimed, true, message);
      await auditCycle(txnStore, role, chain, runKey, 'FAILURE', `vòng chạy tự động: ${message}`);
      return err('INSUFFICIENT_PROFIT_POOL', message);
    }

    const decision = await decideCycle(chain, unallocatedBalance);

    if (decision.kind === 'idle') {
      const runKey = idleRunKey(new Date());

      claimed = await claimRun(runKey, 'KEEPER');
      if (!claimed) return ok(alreadyRunning(base, runKey));

      await closeRun(claimed, false, decision.message);
      await auditCycle(txnStore, role, chain, runKey, 'SUCCESS', `vòng chạy tự động: ${decision.message}`);

      return ok({
        ...base,
        outcome: decision.outcome,
        runId: claimed.id,
        periodKey: decision.periodKey,
        message: decision.message,
      });
    }

    const ctx = chainContext(chain, role, actor);
    const round = await runApprovedPeriod(ctx, decision.period, 'KEEPER');
    if (!round.ok) return round;
    const { run } = round.data;

    return ok({
      ...base,
      outcome: round.data.outcome,
      nextSettledBalance: round.data.nextSettledBalance,
      runId: round.data.runId,
      runNo: round.data.runNo,
      periodId: decision.period.id,
      periodKey: decision.period.periodKey,
      batches: run?.batches ?? 0,
      paid: run?.paid ?? 0,
      failed: run?.failed ?? 0,
      outstanding: run?.outstanding ?? 0,
      stuck: round.data.stuck,
      message: round.data.message,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Lỗi không xác định.';
    await closeRun(claimed, true, reason).catch(() => undefined);
    return toResult(error);
  }
}

async function claimRun(
  runKey: string,
  triggerSource: KeeperTriggerSource,
): Promise<KeeperRunRecord | null> {
  try {
    return await getKeeperStore().startRun({
      jobName: DISTRIBUTION_JOB_NAME,
      periodKey: runKey,
      triggerSource,
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) return null;
    throw error;
  }
}

function alreadyRunning(
  base: Omit<DistributionCycleView, 'outcome' | 'message'>,
  runKey: string,
): DistributionCycleView {
  return {
    ...base,
    outcome: 'ALREADY_RUNNING',
    message:
      `Một vòng khác đã giữ chỗ chạy "${runKey}". Vòng này dừng ngay và KHÔNG chia gì; hai ` +
      `vòng cùng chia một kỳ sẽ gửi cùng một lô hai lần.`,
  };
}

export async function listDistributionRuns(
  input: unknown,
): Promise<Result<DistributionRunLogView[]>> {
  const parsed = keeperRunQuerySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }

  try {
    assertCan(await currentRole(), 'reconcile:read');

    const runs = await getKeeperStore().listRuns({
      jobName: DISTRIBUTION_JOB_NAME,
      limit: parsed.data.limit,
      periodKeyPrefix: parsed.data.periodKey
        ? `${parsed.data.periodKey}${RUN_KEY_SEPARATOR}`
        : undefined,
    });

    return ok(
      runs.map((run) => ({
        id: run.id,
        ...parseRunKey(run.periodKey),
        status: run.status,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        error: run.error,
        triggerSource: run.triggerSource,
      })),
    );
  } catch (error) {
    return toResult(error);
  }
}
