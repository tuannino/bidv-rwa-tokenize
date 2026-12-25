import { CHAIN_ORDER, type ChainKey } from '@bidv/shared';
import {
  CONFIG_KEYS,
  DEMO_PAYMENT_MINT_MAX_VND,
  DISTRIBUTION_BATCH_SIZE,
  WPT_ANNUAL_YIELD_PERCENT,
  WPT_ISSUE_PRICE_VND,
  WPT_PRICE_CHANGE_THRESHOLD,
  WPT_REMAINING_LIFETIME_YEARS,
  WPT_TOKEN_SYMBOL,
  WPT_TOTAL_SUPPLY,
  WPT_TRADING_FEE_PERCENT,
  VAULT_DEFAULT_PERCENT_BPS,
} from '@/lib/config/issue-terms';
import { CONFIG_ROLES, CONFIG_ROLE_NAMES } from '@/lib/rbac/config-role';
import { issuePriceConfigKey } from '@/lib/config/issue-price-key';
import { ROLES, type Role } from '@/lib/rbac';
import type { ConfigValueType } from './config.store.port';
import type { ProjectStatus } from './project.store.port';

export const SEED_ACTOR_ROLE: Role = 'TELLER';

export interface SeedConfigRow {
  key: string;
  value: string;
  type: ConfigValueType;
}

export const SEED_CONFIG_ROWS: readonly SeedConfigRow[] = [
  ...CHAIN_ORDER.map((chain) => ({
    key: issuePriceConfigKey(chain),
    value: String(WPT_ISSUE_PRICE_VND),
    type: 'bigint' as const,
  })),
  {
    key: CONFIG_KEYS.priceChangeThreshold,
    value: String(WPT_PRICE_CHANGE_THRESHOLD),
    type: 'number',
  },
  {
    key: CONFIG_KEYS.remainingLifetimeYears,
    value: String(WPT_REMAINING_LIFETIME_YEARS),
    type: 'number',
  },
  {
    key: CONFIG_KEYS.annualYieldPercent,
    value: String(WPT_ANNUAL_YIELD_PERCENT),
    type: 'number',
  },
  {
    key: CONFIG_KEYS.tradingFeePercent,
    value: String(WPT_TRADING_FEE_PERCENT),
    type: 'number',
  },
  {
    key: CONFIG_KEYS.distributionBatchSize,
    value: String(DISTRIBUTION_BATCH_SIZE),
    type: 'number',
  },
  {
    key: CONFIG_KEYS.vaultDefaultPercentBps,
    value: String(VAULT_DEFAULT_PERCENT_BPS),
    type: 'number',
  },
  {
    key: CONFIG_KEYS.demoPaymentMintMaxVnd,
    value: String(DEMO_PAYMENT_MINT_MAX_VND),
    type: 'bigint',
  },
];

export interface SeedProjectRow {
  tokenSymbol: string;
  name: string;
  totalSupply: string;
  status: ProjectStatus;
  chain: ChainKey;
  contractAddress?: string;
}

const SEED_PROJECT_NAME = 'Dự án điện gió An Viên';

export const SEED_PROJECT_CHAINS: readonly ChainKey[] = ['mock', 'hardhat-local'];

export const SEED_PROJECTS: readonly SeedProjectRow[] = SEED_PROJECT_CHAINS.map((chain) => ({
  tokenSymbol: WPT_TOKEN_SYMBOL,
  name: SEED_PROJECT_NAME,
  totalSupply: String(WPT_TOTAL_SUPPLY),
  status: 'DRAFT' as ProjectStatus,
  chain,
}));

export interface SeedRoleRow {
  name: Role;
  isConfig: boolean;
}

export const SEED_ROLE_ROWS: readonly SeedRoleRow[] = ROLES.map((name) => ({
  name,
  isConfig: CONFIG_ROLES[name],
}));

export const SEED_CONFIG_ROLE_NAMES = CONFIG_ROLE_NAMES;
