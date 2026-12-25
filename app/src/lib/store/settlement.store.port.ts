import type { ChainKey } from '@bidv/shared';
import type { NewAudit } from './store.port';
import { assertStatus, type StoreKind } from './store.errors';

export const SETTLEMENT_ROUND_STATUSES = ['INITIATED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type SettlementRoundStatus = (typeof SETTLEMENT_ROUND_STATUSES)[number];

export const assertSettlementRoundStatus = (value: string): SettlementRoundStatus =>
  assertStatus('SettlementRound', SETTLEMENT_ROUND_STATUSES, value);

export const SETTLEMENT_CASE_STATUSES = ['NOTIFIED', 'CONFIRMED', 'PAID', 'BURNING', 'BURNED', 'FAILED'] as const;
export type SettlementCaseStatus = (typeof SETTLEMENT_CASE_STATUSES)[number];

export const assertSettlementCaseStatus = (value: string): SettlementCaseStatus =>
  assertStatus('SettlementCase', SETTLEMENT_CASE_STATUSES, value);

export const SETTLEMENT_CASE_COLUMNS: Readonly<
  Record<SettlementCaseStatus, { readonly at: string; readonly txHash: string | null }>
> = {
  NOTIFIED: { at: 'notifiedAt', txHash: null },
  CONFIRMED: { at: 'confirmedAt', txHash: null },
  PAID: { at: 'paidAt', txHash: 'paidTxHash' },
  BURNING: { at: 'burnSentAt', txHash: 'burnTxHash' },
  BURNED: { at: 'burnedAt', txHash: 'burnTxHash' },
  FAILED: { at: 'failedAt', txHash: 'burnTxHash' },
};

export interface SettlementRoundRecord {
  id: string;
  snapshotId: number;
  navRate: string;
  status: SettlementRoundStatus;
  chain: ChainKey;
  initiatedAt: string;
  completedAt: string | null;
  projectId: string | null;
  maturityDate: string | null;
  recallFrom: string | null;
  noticeDays: number | null;
  openedBy: string | null;
  reason: string | null;
  freezeRequestedAt: string | null;
  freezeTxHash: string | null;
  frozenAt: string | null;
  cancelledAt: string | null;
  unfreezeRequestedAt: string | null;
  unfreezeTxHash: string | null;
  activeChain: ChainKey | null;
}

export interface NewSettlementRound {
  snapshotId: number;
  navRate: string;
  chain: ChainKey;
  status?: SettlementRoundStatus;
}

export interface SettlementCaseRecord {
  id: string;
  roundId: string;
  holderWallet: string;
  wptAmount: string;
  payoutAmount: string;
  status: SettlementCaseStatus;
  notifiedAt: string | null;
  confirmedAt: string | null;
  paidAt: string | null;
  paidTxHash: string | null;
  burnedAt: string | null;
  burnTxHash: string | null;
  burnSentAt: string | null;
  failedAt: string | null;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NewSettlementCase {
  holderWallet: string;
  wptAmount: string;
  payoutAmount: string;
  status?: SettlementCaseStatus;
}

export interface ISettlementStore {
  readonly kind: StoreKind;

  openRound(round: NewSettlementRound): Promise<SettlementRoundRecord>;
  findRound(id: string): Promise<SettlementRoundRecord | null>;

  listRounds(options?: {
    chain?: ChainKey;
    status?: SettlementRoundStatus;
    limit?: number;
  }): Promise<SettlementRoundRecord[]>;

  setRoundStatus(input: {
    id: string;
    status: SettlementRoundStatus;
    completedAt?: string | null;
  }): Promise<SettlementRoundRecord | null>;

  createCases(input: {
    roundId: string;
    rows: readonly NewSettlementCase[];
  }): Promise<SettlementCaseRecord[]>;

  markCase(input: {
    roundId: string;
    holderWallet: string;
    status: SettlementCaseStatus;
    txHash?: string;
  }): Promise<SettlementCaseRecord | null>;

  listCases(options?: {
    roundId?: string;
    holderWallet?: string;
    status?: SettlementCaseStatus;
    limit?: number;
  }): Promise<SettlementCaseRecord[]>;

  openRecallRound(input: {
    chain: ChainKey; projectId: string; maturityDate: string; recallFrom: string;
    noticeDays: number; openedBy: string; reason: string;
    audit: Omit<NewAudit, 'target'>;
  }): Promise<SettlementRoundRecord>;
  findActiveRound(chain: ChainKey): Promise<SettlementRoundRecord | null>;
  latestRecallRound(chain: ChainKey): Promise<SettlementRoundRecord | null>;
  requestFreeze(input: { id: string; at: string }): Promise<boolean>;
  setFreezeTx(input: { id: string; txHash: string | null; clearRequest?: boolean }): Promise<void>;
  completeFreeze(input: { id: string; frozenAt: string; cases: readonly NewSettlementCase[]; audit: NewAudit }): Promise<SettlementRoundRecord | null>;
  cancelRound(input: { id: string; cancelledAt: string; audit: NewAudit }): Promise<SettlementRoundRecord | null>;
  rescheduleRound(input: { id: string; maturityDate: string; recallFrom: string; noticeDays: number; audit: NewAudit }): Promise<SettlementRoundRecord | null>;
  requestUnfreeze(input: { id: string; at: string }): Promise<boolean>;
  setUnfreezeTx(input: { id: string; txHash: string | null; clearRequest?: boolean }): Promise<void>;
  completeUnfreeze(input: { id: string; audit: NewAudit }): Promise<SettlementRoundRecord | null>;
  addMissingCases(input: { roundId: string; rows: readonly NewSettlementCase[] }): Promise<number>;
  claimCase(input: { roundId: string; holderWallet: string; at: string }): Promise<SettlementCaseRecord | null>;
  attachBurnTx(input: { roundId: string; holderWallet: string; txHash: string }): Promise<boolean>;
  settleCase(input: { roundId: string; holderWallet: string; to: 'BURNED' | 'FAILED'; at: string; reason?: string }): Promise<SettlementCaseRecord | null>;
  listRoundCases(input: { roundId: string; statuses?: readonly SettlementCaseStatus[] }): Promise<SettlementCaseRecord[]>;
  completeRound(input: { id: string; projectId: string; completedAt: string; audit: NewAudit }): Promise<SettlementRoundRecord | null>;
}
