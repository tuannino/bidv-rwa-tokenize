import 'server-only';

import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { ChainKey, TxResult } from '@bidv/shared';
import {
  getLedger,
  LedgerError,
  receiptTimeoutFor,
  type ILedgerPort,
  type VaultConfigParam,
  type VaultLockMode,
  type VaultStatus,
} from '@/lib/ledger';
import { can, type Role } from '@/lib/rbac';
import { currentActorId } from '@/lib/rbac/session';
import { readVaultDefaultPercentBps } from '@/lib/store/config-values';
import { getStore, getVaultStore } from '@/lib/store';
import { authorize, toResult } from './authorize';
import { trackTxn } from './issuance.service';
import { err, ok, type Result } from './result';
import { chainSchema } from './schemas';
import {
  bpsToPercent,
  configEffectiveAt,
  describeVaultConfigStep,
  parseFixedLock,
  percentToBps,
  planVaultConfig,
  VAULT_CONFIG_STEP_LABELS,
  type VaultConfigStep,
  type VaultConfigTarget,
} from './vault-config';

export interface VaultStatusView {
  address: string;
  wptBalance: string;
  vndbBalance: string;
  lockMode: VaultLockMode;
  fixedLockAmount: string;
  percentRateBps: string;
  pendingPercentRateBps: string | null;
  netProceeds: string;
  lockedAmount: string;
  withdrawable: string;
  lastPeriodRef: string;
  lastDistributedPrev: string;
  percentLocked: string;
  payoutWallet: string | null;
  withdrawalsPaused: boolean;
}

export interface VaultPeriodCloseView {
  periodRef: string;
  distributedPrev: string;
  rateBps: string;
  percentLocked: string;
  operator: string;
  txHash: string;
  blockNumber: string;
  timestamp: number;
}

export interface VaultConfigFormView {
  canConfigure: boolean;
  mode: 'PERCENT' | 'FIXED';
  percent: string;
  fixedLock: string;
  percentApplies: 'NOW' | 'NEXT_PERIOD';
  busy: { kind: 'CONFIG' | 'WITHDRAW' | 'RECALL'; acquiredAt: string } | null;
}

export interface VaultOverviewView {
  chain: ChainKey;
  status: VaultStatusView | null;
  history: VaultPeriodCloseView[];
  historyError: string | null;
  configEffective: { at: number | null; unknown: boolean } | null;
  configEffectiveError: string | null;
  config: VaultConfigFormView | null;
  canResolveWithdrawals: boolean;
}

export async function getVaultOverview(input: unknown): Promise<Result<VaultOverviewView>> {
  const parsed = chainSchema.safeParse(
    typeof input === 'object' && input !== null ? (input as { chain?: unknown }).chain : undefined,
  );
  if (!parsed.success) return err('VALIDATION', 'Chain không hợp lệ.');
  const chain = parsed.data;

  try {
    const role = await authorize('vault:read', null, chain);
    const ledger = getLedger(chain);
    const status = await ledger.vaultStatus();
    const canResolveWithdrawals = can(role, 'vault:reconcile');
    if (status === null) {
      return ok({
        chain,
        status: null,
        history: [],
        historyError: null,
        configEffective: null,
        configEffectiveError: null,
        config: null,
        canResolveWithdrawals,
      });
    }

    const [closes, configEvents, defaultBps, busy] = await Promise.all([
      settle(ledger.vaultPeriodCloses(10)),
      settle(ledger.vaultConfigEvents()),
      readVaultDefaultPercentBps(),
      getVaultStore().findOperationLock(chain),
    ]);
    const history: VaultPeriodCloseView[] = closes.ok
      ? closes.value.map((entry) => ({
          periodRef: entry.periodRef.toString(),
          distributedPrev: entry.distributedPrev.toString(),
          rateBps: entry.rateBps.toString(),
          percentLocked: entry.percentLocked.toString(),
          operator: entry.operator,
          txHash: entry.txHash,
          blockNumber: entry.blockNumber.toString(),
          timestamp: entry.timestamp,
        }))
      : [];
    const configEffective = configEvents.ok
      ? configEffectiveAt({ lockMode: status.lockMode, events: configEvents.value })
      : null;
    const percentBps =
      status.lockMode === 'UNSET' ? BigInt(defaultBps) : (status.pendingPercentRateBps ?? status.percentRateBps);

    return ok({
      chain,
      status: toStatusView(status),
      history,
      historyError: closes.ok ? null : closes.error,
      configEffective,
      configEffectiveError: configEvents.ok ? null : configEvents.error,
      config: {
        canConfigure: can(role, 'vault:configure'),
        mode: status.lockMode === 'FIXED' ? 'FIXED' : 'PERCENT',
        percent: percentBps > 0n ? bpsToPercent(percentBps) : bpsToPercent(defaultBps),
        fixedLock: status.fixedLockAmount > 0n ? status.fixedLockAmount.toString() : '',
        percentApplies: status.lastPeriodRef > 0n ? 'NEXT_PERIOD' : 'NOW',
        busy: busy ? { kind: busy.kind, acquiredAt: busy.acquiredAt } : null,
      },
      canResolveWithdrawals,
    });
  } catch (error) {
    return toResult(error);
  }
}

async function settle<T>(read: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await read };
  } catch (error) {
    const converted = toResult<never>(error);
    return { ok: false, error: converted.ok ? 'Không đọc được.' : converted.error };
  }
}

function toStatusView(status: VaultStatus): VaultStatusView {
  return {
    address: status.address,
    wptBalance: status.wptBalance.toString(),
    vndbBalance: status.vndbBalance.toString(),
    lockMode: status.lockMode,
    fixedLockAmount: status.fixedLockAmount.toString(),
    percentRateBps: status.percentRateBps.toString(),
    pendingPercentRateBps: status.pendingPercentRateBps?.toString() ?? null,
    netProceeds: status.netProceeds.toString(),
    lockedAmount: status.lockedAmount.toString(),
    withdrawable: status.withdrawable.toString(),
    lastPeriodRef: status.lastPeriodRef.toString(),
    lastDistributedPrev: status.lastDistributedPrev.toString(),
    percentLocked: status.percentLocked.toString(),
    payoutWallet: status.payoutWallet,
    withdrawalsPaused: status.withdrawalsPaused,
  };
}

const saveVaultConfigSchema = z.object({
  chain: chainSchema,
  mode: z.enum(['PERCENT', 'FIXED']),
  percent: z.string().max(20).optional().default(''),
  fixedLock: z.string().max(80).optional().default(''),
});

const ONE_MODE_ONLY = 'Chỉ nhập một trong hai: tỷ lệ % hoặc số khoá cố định.';

export interface VaultConfigStepView {
  kind: VaultConfigStep['kind'];
  label: string;
  detail: string;
  txHash: string;
}

export interface SaveVaultConfigView {
  outcome: 'SAVED' | 'NO_CHANGE';
  steps: VaultConfigStepView[];
  status: VaultStatusView;
}

export function vaultConfigLockTakeOverBefore(chain: ChainKey, now: Date = new Date()): Date {
  return new Date(now.getTime() - receiptTimeoutFor(chain));
}

function sendConfigStep(ledger: ILedgerPort, step: VaultConfigStep): Promise<TxResult> {
  switch (step.kind) {
    case 'setFixedLock':
      return ledger.setVaultFixedLock(step.amount);
    case 'setPercentRate':
      return ledger.setVaultPercentRate(step.bps);
    case 'setLockMode':
      return ledger.setVaultLockMode(step.mode);
  }
}

export async function saveVaultConfig(input: unknown): Promise<Result<SaveVaultConfigView>> {
  const parsed = saveVaultConfigSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain } = parsed.data;

  let role;
  try {
    role = await authorize('vault:configure', null, chain);
  } catch (error) {
    return toResult(error);
  }
  const store = getStore();
  const audit = (outcome: 'SUCCESS' | 'FAILURE', detail: string, target: string | null = null) =>
    store.appendAudit({ actorRole: role, action: 'vault:configure', target, outcome, detail, chain });

  const fieldErrors: Record<string, string[]> = {};
  const { mode } = parsed.data;
  const hasPercent = parsed.data.percent.trim() !== '';
  const hasFixedLock = parsed.data.fixedLock.trim() !== '';
  let percentBps: bigint | null = null;
  let fixedLock: bigint | null = null;
  if (hasPercent && hasFixedLock) {
    fieldErrors[mode === 'PERCENT' ? 'fixedLock' : 'percent'] = [ONE_MODE_ONLY];
  } else if (mode === 'PERCENT') {
    percentBps = percentToBps(parsed.data.percent);
    if (percentBps === null) {
      fieldErrors.percent = ['Tỷ lệ là số phần trăm lớn hơn 0, không quá 100, tối đa hai chữ số thập phân.'];
    }
  } else {
    const parsedLock = parseFixedLock(parsed.data.fixedLock);
    if (parsedLock === null || parsedLock === 'INVALID') {
      fieldErrors.fixedLock = ['Số khoá cố định là số nguyên VNDB lớn hơn 0.'];
    } else {
      fixedLock = parsedLock;
    }
  }
  const target: VaultConfigTarget | null =
    mode === 'PERCENT'
      ? percentBps === null ? null : { mode, percentBps }
      : fixedLock === null ? null : { mode, fixedLock };
  if (Object.keys(fieldErrors).length > 0 || target === null) {
    await audit('FAILURE', `Từ chối trước khi gửi: ${Object.values(fieldErrors).flat().join(' ')}`);
    return err('VALIDATION', 'Cấu hình khoá chưa hợp lệ.', fieldErrors);
  }

  const vaultStore = getVaultStore();
  const refId = randomUUID();
  const actor = await currentActorId(role);
  const lock = await vaultStore.acquireOperationLock({
    chain,
    kind: 'CONFIG',
    refId,
    actor,
    takeOverConfigBefore: vaultConfigLockTakeOverBefore(chain),
  });
  if (!lock) {
    const held = await vaultStore.findOperationLock(chain);
    const busyLabel = held?.kind === 'WITHDRAW' ? 'lệnh rút đang dở'
      : held?.kind === 'RECALL' ? 'đợt đóng băng hoặc thu hồi token đang chạy'
        : 'lần lưu cấu hình khác';
    const busy = `Vault đang có thao tác khác (${busyLabel}); thử lại sau.`;
    await audit('FAILURE', busy);
    return err('VAULT_BUSY', busy);
  }

  let keepLock = false;
  try {
    const ledger = getLedger(chain);
    const status = await ledger.vaultStatus();
    if (!status) return err('VALIDATION', `Chain "${chain}" không có vault thanh toán SPV để cấu hình.`);

    const steps = planVaultConfig(status, target);
    const done: VaultConfigStepView[] = [];
    for (const step of steps) {
      const label = VAULT_CONFIG_STEP_LABELS[step.kind];
      const detail = describeVaultConfigStep(step);
      let receipt: TxResult;
      try {
        const pending = await sendConfigStep(ledger, step);
        receipt = await trackTxn({
          chain,
          pending,
          operation: `vault:${step.kind}`,
          fromWallet: null,
          toWallet: status.address,
          amount: step.kind === 'setFixedLock' ? step.amount : step.kind === 'setPercentRate' ? step.bps : 0n,
          role,
        });
      } catch (error) {
        const reason = error instanceof LedgerError ? error.message : error instanceof Error ? error.message : String(error);
        return await configFailure(done, label, reason);
      }
      if (receipt.status === 'PENDING') keepLock = true;
      if (receipt.status !== 'CONFIRMED') {
        return await configFailure(
          done,
          label,
          receipt.status === 'PENDING'
            ? `chưa có biên nhận của ${receipt.txHash} sau thời gian chờ; giao dịch có thể vẫn vào block.`
            : (receipt.reason ?? `giao dịch ${receipt.txHash} bị revert.`),
        );
      }
      await audit('SUCCESS', `${label}: ${detail}; tx ${receipt.txHash}.`, status.address);
      done.push({ kind: step.kind, label, detail, txHash: receipt.txHash });
    }

    const after = await ledger.vaultStatus();
    return ok({ outcome: done.length === 0 ? 'NO_CHANGE' : 'SAVED', steps: done, status: toStatusView(after ?? status) });
  } catch (error) {
    return toResult(error);
  } finally {
    if (!keepLock) await vaultStore.releaseOperationLock({ chain, refId });
  }

  async function configFailure(done: VaultConfigStepView[], failedLabel: string, reason: string) {
    const summary =
      `Lưu cấu hình dừng ở bước "${failedLabel}": ${reason} ` +
      (done.length > 0 ? `Đã xong: ${done.map((step) => step.label).join(', ')}. ` : 'Chưa bước nào lên chuỗi. ') +
      'Lưu lại để gửi phần còn thiếu.';
    await audit('FAILURE', summary);
    return err<SaveVaultConfigView>('LEDGER', summary, {
      completedSteps: done.map((step) => step.kind),
      failedStep: [failedLabel],
    });
  }
}

const historySchema = z.object({
  chain: chainSchema,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const INITIAL_CONFIG_VALUE: Readonly<Record<VaultConfigParam, string | null>> = {
  LOCK_MODE: 'UNSET',
  PERCENT_RATE: '0',
  PENDING_PERCENT_RATE: null,
  FIXED_LOCK: '0',
  PAYOUT_WALLET: null,
};

export interface VaultConfigHistoryRow {
  param: VaultConfigParam;
  oldValue: string | null;
  newValue: string;
  txHash: string;
  blockNumber: string;
  timestamp: number;
  actor: { source: 'APP'; role: Role; signer: string | null } | { source: 'OUTSIDE_APP' };
}

export interface VaultConfigHistoryPage {
  rows: VaultConfigHistoryRow[];
  total: number;
  page: number;
  pageSize: number;
}

export async function getVaultConfigHistory(input: unknown): Promise<Result<VaultConfigHistoryPage>> {
  const parsed = historySchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain, page, pageSize } = parsed.data;
  try {
    await authorize('vault:read', null, chain);
    const events = await getLedger(chain).vaultConfigEvents();
    const last = new Map<VaultConfigParam, string | null>();
    const withOld = events.map((event) => {
      const oldValue = last.has(event.param) ? last.get(event.param)! : INITIAL_CONFIG_VALUE[event.param];
      last.set(event.param, event.value);
      return { event, oldValue };
    });
    const newestFirst = withOld.reverse();
    const slice = newestFirst.slice((page - 1) * pageSize, page * pageSize);
    const store = getStore();
    const rows = await Promise.all(
      slice.map(async ({ event, oldValue }): Promise<VaultConfigHistoryRow> => {
        const txn = await store.findTxnByHash(chain, event.txHash);
        return {
          param: event.param,
          oldValue,
          newValue: event.value,
          txHash: event.txHash,
          blockNumber: event.blockNumber.toString(),
          timestamp: event.timestamp,
          actor: txn ? { source: 'APP', role: txn.actorRole, signer: txn.actorAddress } : { source: 'OUTSIDE_APP' },
        };
      }),
    );
    return ok({ rows, total: newestFirst.length, page, pageSize });
  } catch (error) {
    return toResult(error);
  }
}
