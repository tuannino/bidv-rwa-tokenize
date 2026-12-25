import type { ChainKey } from '@bidv/shared';
import { assertStatus, type StoreKind } from './store.errors';

export const DISTRIBUTION_PERIOD_STATUSES = [
  'OPENING',
  'OPEN',
  'DISTRIBUTING',
  'COMPLETED',
  'EXPIRED',
  'CLOSED',
] as const;
export type DistributionPeriodStatus = (typeof DISTRIBUTION_PERIOD_STATUSES)[number];

export const assertDistributionPeriodStatus = (value: string): DistributionPeriodStatus =>
  assertStatus('DistributionPeriod', DISTRIBUTION_PERIOD_STATUSES, value);

export const ACTIVE_PERIOD_STATUSES = ['OPENING', 'OPEN', 'DISTRIBUTING'] as const satisfies readonly DistributionPeriodStatus[];

export const isActivePeriodStatus = (status: DistributionPeriodStatus): boolean =>
  (ACTIVE_PERIOD_STATUSES as readonly DistributionPeriodStatus[]).includes(status);

export const DISTRIBUTION_APPROVAL_STATUSES = ['APPROVED', 'AMOUNT_CHANGED'] as const;
export type DistributionApprovalStatus = (typeof DISTRIBUTION_APPROVAL_STATUSES)[number];

export const assertDistributionApprovalStatus = (value: string): DistributionApprovalStatus =>
  assertStatus('DistributionPeriod.approvalStatus', DISTRIBUTION_APPROVAL_STATUSES, value);

export const DISTRIBUTION_PAYOUT_STATUSES = ['PENDING', 'SENT', 'PAID', 'FAILED', 'EXPIRED'] as const;
export type DistributionPayoutStatus = (typeof DISTRIBUTION_PAYOUT_STATUSES)[number];

export const assertDistributionPayoutStatus = (value: string): DistributionPayoutStatus =>
  assertStatus('DistributionPayout', DISTRIBUTION_PAYOUT_STATUSES, value);

export const VAULT_CLOSE_STATUSES = ['PENDING', 'SENT', 'DONE', 'CONFLICT'] as const;
export type VaultCloseStatus = (typeof VAULT_CLOSE_STATUSES)[number];

export const assertVaultCloseStatus = (value: string): VaultCloseStatus =>
  assertStatus('DistributionPeriod.vaultCloseStatus', VAULT_CLOSE_STATUSES, value);

export interface DistributionPeriodRecord {
  id: string;
  periodKey: string;
  snapshotId: number;
  totalAmount: string;
  totalSupplyAt: string;
  status: DistributionPeriodStatus;
  chain: ChainKey;
  openedAt: string;
  completedAt: string | null;
  distributorAddress: string | null;
  distributionId: number | null;
  openTxHash: string | null;
  vaultPeriodRef: number | null;
  vaultCloseStatus: VaultCloseStatus | null;
  vaultCloseTxHash: string | null;
  approvalStatus: DistributionApprovalStatus | null;
  expectedAmount: string | null;
  approvedAmount: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  reapprovedFrom: string | null;
  activeChain: ChainKey | null;
}

export interface NewDistributionPeriod {
  periodKey: string;
  snapshotId: number;
  totalAmount: string;
  totalSupplyAt: string;
  chain: ChainKey;
  status?: DistributionPeriodStatus;
}

export interface DistributionPayoutRecord {
  id: string;
  periodId: string;
  investorWallet: string;
  balanceAt: string;
  amount: string;
  status: DistributionPayoutStatus;
  txHash: string | null;
  batchNo: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface NewDistributionPayout {
  investorWallet: string;
  balanceAt: string;
  amount: string;
  status?: DistributionPayoutStatus;
  batchNo?: number | null;
}

export interface IDistributionStore {
  readonly kind: StoreKind;

  openPeriod(period: NewDistributionPeriod): Promise<DistributionPeriodRecord>;

  findPeriod(id: string): Promise<DistributionPeriodRecord | null>;
  findPeriodByKey(periodKey: string): Promise<DistributionPeriodRecord | null>;

  reservePeriod(input: {
    periodKey: string;
    chain: ChainKey;
    approval?: { expectedAmount: string; approvedBy: string };
  }): Promise<DistributionPeriodRecord>;

  setOpenTxHash(input: { id: string; openTxHash: string }): Promise<DistributionPeriodRecord | null>;

  completeOpening(input: {
    id: string;
    distributionId: number;
    distributorAddress: string;
    snapshotId: number;
    totalAmount: string;
    totalSupplyAt: string;
  }): Promise<DistributionPeriodRecord | null>;

  deleteOpeningPeriod(id: string): Promise<boolean>;

  reserveVaultClose(input: { id: string; vaultPeriodRef: number }): Promise<DistributionPeriodRecord | null>;

  transitionVaultClose(input: {
    id: string;
    from: VaultCloseStatus;
    to: VaultCloseStatus;
    expectedTxHash?: string | null;
    txHash?: string | null;
  }): Promise<DistributionPeriodRecord | null>;

  listPeriods(options?: {
    chain?: ChainKey;
    status?: DistributionPeriodStatus;
    limit?: number;
    offset?: number;
  }): Promise<DistributionPeriodRecord[]>;

  countPeriods(options?: { chain?: ChainKey }): Promise<number>;

  findActivePeriod(chain: ChainKey): Promise<DistributionPeriodRecord | null>;

  setApproval(input: {
    id: string;
    from: DistributionApprovalStatus | null;
    approvalStatus: DistributionApprovalStatus;
    approvedAmount?: string | null;
    approvedBy?: string;
    approvedAt?: string;
    reapprovedFrom?: string | null;
  }): Promise<DistributionPeriodRecord | null>;

  setPeriodStatus(input: {
    id: string;
    status: DistributionPeriodStatus;
    completedAt?: string | null;
  }): Promise<DistributionPeriodRecord | null>;

  createPayouts(input: {
    periodId: string;
    rows: readonly NewDistributionPayout[];
  }): Promise<DistributionPayoutRecord[]>;

  markPayout(input: {
    periodId: string;
    investorWallet: string;
    status: DistributionPayoutStatus;
    txHash?: string | null;
    batchNo?: number | null;
  }): Promise<DistributionPayoutRecord | null>;

  listPayouts(options?: {
    periodId?: string;
    investorWallet?: string;
    status?: DistributionPayoutStatus;
    limit?: number;
    offset?: number;
  }): Promise<DistributionPayoutRecord[]>;

  countPayouts(options: { periodId: string }): Promise<number>;
}
