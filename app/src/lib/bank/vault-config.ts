import type { VaultConfigParam, VaultLockMode } from '@/lib/ledger';
import { formatAmount } from '@/lib/format';

const PERCENT_PATTERN = /^(\d{1,3})(?:\.(\d{1,2}))?$/;

export function percentToBps(input: string): bigint | null {
  const match = PERCENT_PATTERN.exec(input.trim());
  if (!match) return null;
  const bps = BigInt(match[1]!) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  return bps > 0n && bps <= 10_000n ? bps : null;
}

export function bpsToPercent(bps: bigint | string | number): string {
  const value = BigInt(bps);
  const whole = value / 100n;
  const fraction = (value % 100n).toString().padStart(2, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function parseFixedLock(input: string | null | undefined): bigint | null | 'INVALID' {
  const value = input?.trim() ?? '';
  if (value === '') return null;
  if (!/^\d+$/.test(value)) return 'INVALID';
  const amount = BigInt(value);
  return amount > 0n ? amount : 'INVALID';
}

export type VaultConfigStep =
  | { kind: 'setFixedLock'; amount: bigint; previous: bigint }
  | { kind: 'setPercentRate'; bps: bigint; previous: bigint }
  | { kind: 'setLockMode'; mode: Exclude<VaultLockMode, 'UNSET'>; previous: VaultLockMode };

export const VAULT_CONFIG_STEP_LABELS: Readonly<Record<VaultConfigStep['kind'], string>> = {
  setFixedLock: 'Đặt số khoá cố định',
  setPercentRate: 'Đặt tỷ lệ khoá',
  setLockMode: 'Đổi chế độ khoá',
};

export interface VaultConfigCurrent {
  lockMode: VaultLockMode;
  fixedLockAmount: bigint;
  percentRateBps: bigint;
  pendingPercentRateBps: bigint | null;
}

export type VaultConfigTarget = { mode: 'PERCENT'; percentBps: bigint } | { mode: 'FIXED'; fixedLock: bigint };

export function planVaultConfig(current: VaultConfigCurrent, target: VaultConfigTarget): VaultConfigStep[] {
  const steps: VaultConfigStep[] = [];
  if (target.mode === 'FIXED') {
    if (current.fixedLockAmount !== target.fixedLock) {
      steps.push({ kind: 'setFixedLock', amount: target.fixedLock, previous: current.fixedLockAmount });
    }
    if (current.lockMode !== 'FIXED') steps.push({ kind: 'setLockMode', mode: 'FIXED', previous: current.lockMode });
    return steps;
  }
  const effectiveRate = current.pendingPercentRateBps ?? current.percentRateBps;
  if (effectiveRate !== target.percentBps) {
    steps.push({ kind: 'setPercentRate', bps: target.percentBps, previous: effectiveRate });
  }
  if (current.lockMode !== 'PERCENT') steps.push({ kind: 'setLockMode', mode: 'PERCENT', previous: current.lockMode });
  return steps;
}

export function configEffectiveAt(input: {
  lockMode: VaultLockMode;
  events: readonly { param: VaultConfigParam; blockNumber: bigint; logIndex: number; timestamp: number }[];
}): { at: number | null; unknown: boolean } {
  if (input.lockMode === 'UNSET') return { at: null, unknown: false };
  const valueParam: VaultConfigParam = input.lockMode === 'FIXED' ? 'FIXED_LOCK' : 'PERCENT_RATE';
  let latest: (typeof input.events)[number] | null = null;
  for (const event of input.events) {
    if (event.param !== 'LOCK_MODE' && event.param !== valueParam) continue;
    if (
      latest === null ||
      event.blockNumber > latest.blockNumber ||
      (event.blockNumber === latest.blockNumber && event.logIndex > latest.logIndex)
    ) {
      latest = event;
    }
  }
  if (latest === null) return { at: null, unknown: false };
  return latest.timestamp === 0 ? { at: null, unknown: true } : { at: latest.timestamp, unknown: false };
}

export function describeVaultConfigStep(step: VaultConfigStep): string {
  switch (step.kind) {
    case 'setFixedLock':
      return `số khoá cố định ${formatAmount(step.previous)} thành ${formatAmount(step.amount)} VNDB`;
    case 'setPercentRate':
      return `tỷ lệ khoá ${bpsToPercent(step.previous)}% thành ${bpsToPercent(step.bps)}%`;
    case 'setLockMode':
      return `chế độ khoá ${step.previous} thành ${step.mode}`;
  }
}
