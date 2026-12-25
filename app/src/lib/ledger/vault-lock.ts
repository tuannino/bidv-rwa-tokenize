import type { VaultLockMode } from './ledger.port';

export const VAULT_BPS_DENOMINATOR = 10_000n;

export interface VaultLockInput {
  lockMode: VaultLockMode;
  fixedLockAmount: bigint;
  percentRateBps: bigint;
  netProceeds: bigint;
  lastPeriodRef: bigint;
  percentLocked: bigint;
  vndbBalance: bigint;
}

export function mulDivFloor(x: bigint, y: bigint, denominator: bigint): bigint {
  if (x < 0n || y < 0n || denominator <= 0n) throw new RangeError('mulDivFloor chỉ nhận số không âm và mẫu dương.');
  return (x * y) / denominator;
}

export function vaultLockedAmount(input: VaultLockInput): bigint {
  if (input.lockMode === 'UNSET') return input.vndbBalance;
  if (input.lockMode === 'FIXED') return input.fixedLockAmount;
  if (input.lastPeriodRef === 0n) {
    return mulDivFloor(input.netProceeds, input.percentRateBps, VAULT_BPS_DENOMINATOR);
  }
  return input.percentLocked;
}

export function vaultWithdrawable(input: VaultLockInput): bigint {
  const locked = vaultLockedAmount(input);
  return input.vndbBalance > locked ? input.vndbBalance - locked : 0n;
}

export function vaultPercentLockedAfterClose(distributedPrev: bigint, rateBps: bigint): bigint {
  return mulDivFloor(distributedPrev, rateBps, VAULT_BPS_DENOMINATOR);
}

export function netProceedsAfterSell(netProceeds: bigint, vndbAmount: bigint): bigint {
  return netProceeds > vndbAmount ? netProceeds - vndbAmount : 0n;
}
