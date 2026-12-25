import 'server-only';

import {
  CONFIG_KEYS,
  DEMO_PAYMENT_MINT_MAX_VND,
  DISTRIBUTION_BATCH_SIZE,
  DISTRIBUTION_BATCH_SIZE_MAX,
  DISTRIBUTION_MAX_BATCHES_PER_RUN,
  DISTRIBUTION_MAX_BATCHES_PER_RUN_MAX,
  DISTRIBUTION_MIN_NEW_BALANCE,
  DISTRIBUTION_STUCK_AFTER_RUNS,
  ORDER_PERMIT_MIN_REMAINING_SECONDS,
  ORDER_PERMIT_TTL_SECONDS,
  VAULT_DEFAULT_PERCENT_BPS,
  WPT_ANNUAL_YIELD_PERCENT,
  WPT_ISSUE_PRICE_VND,
  WPT_PRICE_CHANGE_THRESHOLD,
  WPT_REMAINING_LIFETIME_YEARS,
  WPT_TRADING_FEE_PERCENT,
} from '@/lib/config/issue-terms';
import type { ChainKey } from '@bidv/shared';
import { issuePriceConfigKey } from '@/lib/config/issue-price-key';
import { getConfigStore } from './index';

export async function readIssuePriceVnd(chain: ChainKey): Promise<bigint> {
  const row = await getConfigStore().getConfig(issuePriceConfigKey(chain));
  return row ? BigInt(row.value) : BigInt(WPT_ISSUE_PRICE_VND);
}

export async function readPriceChangeThreshold(): Promise<number> {
  const row = await getConfigStore().getConfig(CONFIG_KEYS.priceChangeThreshold);
  if (!row) return WPT_PRICE_CHANGE_THRESHOLD;

  const parsed = Number(row.value);
  return Number.isFinite(parsed) && parsed > 1 ? parsed : WPT_PRICE_CHANGE_THRESHOLD;
}

export interface TokenTerms {
  remainingLifetimeYears: number;
  annualYieldPercent: number;
  tradingFeePercent: number;
}

export async function readTokenTerms(): Promise<TokenTerms> {
  const store = getConfigStore();
  const [lifetime, annualYield, tradingFee] = await Promise.all([
    store.getConfig(CONFIG_KEYS.remainingLifetimeYears),
    store.getConfig(CONFIG_KEYS.annualYieldPercent),
    store.getConfig(CONFIG_KEYS.tradingFeePercent),
  ]);

  const lifetimeValue = Number(lifetime?.value);
  const yieldValue = Number(annualYield?.value);
  const feeValue = Number(tradingFee?.value);

  return {
    remainingLifetimeYears:
      Number.isInteger(lifetimeValue) && lifetimeValue > 0
        ? lifetimeValue
        : WPT_REMAINING_LIFETIME_YEARS,
    annualYieldPercent:
      Number.isFinite(yieldValue) && yieldValue >= 0 ? yieldValue : WPT_ANNUAL_YIELD_PERCENT,
    tradingFeePercent:
      Number.isFinite(feeValue) && feeValue >= 0 ? feeValue : WPT_TRADING_FEE_PERCENT,
  };
}

export async function readDistributionBatchSize(): Promise<number> {
  const row = await getConfigStore().getConfig(CONFIG_KEYS.distributionBatchSize);
  if (!row) return DISTRIBUTION_BATCH_SIZE;

  const parsed = Number(row.value);
  const usable =
    Number.isInteger(parsed) && parsed >= 1 && parsed <= DISTRIBUTION_BATCH_SIZE_MAX;
  return usable ? parsed : DISTRIBUTION_BATCH_SIZE;
}

export async function readDistributionDustWallet(): Promise<string | null> {
  const row = await getConfigStore().getConfig(CONFIG_KEYS.distributionDustWallet);
  const value = row?.value.trim();
  return value ? value : null;
}

async function readBoundedInt(
  key: string,
  fallback: number,
  min: number,
  max: number,
): Promise<number> {
  const row = await getConfigStore().getConfig(key);
  if (!row) return fallback;

  const parsed = Number(row.value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

export async function readDistributionMaxBatchesPerRun(): Promise<number> {
  return readBoundedInt(
    CONFIG_KEYS.distributionMaxBatchesPerRun,
    DISTRIBUTION_MAX_BATCHES_PER_RUN,
    1,
    DISTRIBUTION_MAX_BATCHES_PER_RUN_MAX,
  );
}

export async function readDistributionStuckAfterRuns(): Promise<number> {
  return readBoundedInt(CONFIG_KEYS.distributionStuckAfterRuns, DISTRIBUTION_STUCK_AFTER_RUNS, 1, 1_000);
}

export async function readDistributionMinNewBalance(): Promise<bigint> {
  const row = await getConfigStore().getConfig(CONFIG_KEYS.distributionMinNewBalance);
  const value = row?.value.trim();
  if (!value || !/^\d+$/.test(value)) return BigInt(DISTRIBUTION_MIN_NEW_BALANCE);

  const parsed = BigInt(value);
  return parsed > 0n ? parsed : BigInt(DISTRIBUTION_MIN_NEW_BALANCE);
}

export async function readDistributionSettledBalance(): Promise<bigint> {
  const row = await getConfigStore().getConfig(CONFIG_KEYS.distributionLastSettledBalance);
  const value = row?.value.trim();
  return value && /^\d+$/.test(value) ? BigInt(value) : 0n;
}

const UINT = /^\d+$/;

export async function readDemoPaymentMintMax(): Promise<bigint> {
  const row = await getConfigStore().getConfig(CONFIG_KEYS.demoPaymentMintMaxVnd);
  const value = row?.value.trim();
  const parsed = value && UINT.test(value) ? BigInt(value) : 0n;
  return parsed > 0n ? parsed : BigInt(DEMO_PAYMENT_MINT_MAX_VND);
}

export async function readVaultDefaultPercentBps(): Promise<number> {
  const row = await getConfigStore().getConfig(CONFIG_KEYS.vaultDefaultPercentBps);
  const value = row?.value.trim();
  const parsed = value && UINT.test(value) ? Number(value) : 0;
  return parsed >= 1 && parsed <= 10_000 ? parsed : VAULT_DEFAULT_PERCENT_BPS;
}

export interface OrderPermitWindow {
  ttlSeconds: number;
  minRemainingSeconds: number;
}

export async function readOrderPermitWindow(): Promise<OrderPermitWindow> {
  const [ttlSeconds, minRemainingSeconds] = await Promise.all([
    readBoundedInt(CONFIG_KEYS.orderPermitTtlSeconds, ORDER_PERMIT_TTL_SECONDS, 60, 86_400),
    readBoundedInt(
      CONFIG_KEYS.orderPermitMinRemainingSeconds,
      ORDER_PERMIT_MIN_REMAINING_SECONDS,
      0,
      3_600,
    ),
  ]);
  return minRemainingSeconds < ttlSeconds
    ? { ttlSeconds, minRemainingSeconds }
    : { ttlSeconds: ORDER_PERMIT_TTL_SECONDS, minRemainingSeconds: ORDER_PERMIT_MIN_REMAINING_SECONDS };
}
