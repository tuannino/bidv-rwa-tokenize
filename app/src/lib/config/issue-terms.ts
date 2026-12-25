import { tokenParameters } from '@bidv/shared';

export const WPT_ISSUE_PRICE_VND = tokenParameters.wptIssuePriceVnd;

export const WPT_TOTAL_SUPPLY = tokenParameters.wptSupplyCap;

export const WPT_PRICE_CHANGE_THRESHOLD = 2;

export const WPT_REMAINING_LIFETIME_YEARS = 15;

export const WPT_ANNUAL_YIELD_PERCENT = 5.8;

export const WPT_TRADING_FEE_PERCENT = 0;

export const CONFIG_KEYS = {
  issuePriceVnd: 'wpt.issue_price_vnd',
  priceChangeThreshold: 'wpt.price_change_threshold',
  remainingLifetimeYears: 'wpt.remaining_lifetime_years',
  annualYieldPercent: 'wpt.annual_yield_percent',
  tradingFeePercent: 'wpt.trading_fee_percent',
  distributionBatchSize: 'distribution.batch_size',
  distributionDustWallet: 'distribution.dust_wallet',

  distributionLastSettledBalance: 'distribution.last_settled_balance',
  distributionMaxBatchesPerRun: 'distribution.max_batches_per_run',
  distributionMinNewBalance: 'distribution.min_new_balance',
  distributionStuckAfterRuns: 'distribution.stuck_after_runs',

  demoPaymentMintMaxVnd: 'demo.payment_mint_max_vnd',

  orderPermitTtlSeconds: 'order.permit_ttl_seconds',
  orderPermitMinRemainingSeconds: 'order.permit_min_remaining_seconds',

  vaultDefaultPercentBps: 'vault.default_percent_bps',
} as const;

export const DISTRIBUTION_BATCH_SIZE = 50;

export const DISTRIBUTION_BATCH_SIZE_MAX = 500;

export const DISTRIBUTION_MAX_BATCHES_PER_RUN = 5;

export const DISTRIBUTION_MAX_BATCHES_PER_RUN_MAX = 100;

export const DISTRIBUTION_MIN_NEW_BALANCE = 1_000;

export const DISTRIBUTION_STUCK_AFTER_RUNS = 3;

export const DEMO_PAYMENT_MINT_MAX_VND = 1_000_000_000;

export const VAULT_DEFAULT_PERCENT_BPS = 2_000;

export const DEMO_PAYMENT_QUICK_AMOUNTS = [
  { label: 'Nhà đầu tư mẫu', amountVnd: 500_000_000 },
  { label: 'Ví người bán', amountVnd: DEMO_PAYMENT_MINT_MAX_VND },
] as const;

export const ORDER_PERMIT_TTL_SECONDS = 1_800;

export const ORDER_PERMIT_MIN_REMAINING_SECONDS = 120;

export const WPT_TOKEN_SYMBOL = 'WPT';
