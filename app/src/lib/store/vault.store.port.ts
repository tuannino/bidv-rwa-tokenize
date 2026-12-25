import type { ChainKey } from '@bidv/shared';
import { assertStatus, StoreUsageError, type StoreKind } from './store.errors';

export const VAULT_OPERATION_KINDS = ['CONFIG', 'WITHDRAW', 'RECALL'] as const;
export type VaultOperationKind = (typeof VAULT_OPERATION_KINDS)[number];

export const assertVaultOperationKind = (value: string): VaultOperationKind =>
  assertStatus('VaultOperationLock', VAULT_OPERATION_KINDS, value);

export interface VaultOperationLockRecord {
  chain: ChainKey;
  kind: VaultOperationKind;
  refId: string;
  actor: string;
  acquiredAt: string;
}

export interface AcquireVaultLockInput {
  chain: ChainKey;
  kind: VaultOperationKind;
  refId: string;
  actor: string;
  takeOverConfigBefore?: Date;
  takeOverRecallBefore?: Date;
}

export interface IVaultStore extends IVaultWithdrawStore {
  readonly kind: StoreKind;

  acquireOperationLock(input: AcquireVaultLockInput): Promise<VaultOperationLockRecord | null>;

  releaseOperationLock(input: { chain: ChainKey; refId: string }): Promise<boolean>;

  findOperationLock(chain: ChainKey): Promise<VaultOperationLockRecord | null>;
}

export const WITHDRAW_STATUSES = [
  'PAYOUT_SENDING',
  'PAYOUT_SENT',
  'PAYOUT_SET',
  'PAYOUT_REVIEW',
  'SENDING',
  'SENT',
  'COMPLETED',
  'FAILED',
  'NEEDS_REVIEW',
] as const;
export type WithdrawStatus = (typeof WITHDRAW_STATUSES)[number];

export const assertWithdrawStatus = (value: string): WithdrawStatus =>
  assertStatus('WithdrawRequest', WITHDRAW_STATUSES, value);

export const WITHDRAW_TRANSITIONS: Readonly<Record<WithdrawStatus, readonly WithdrawStatus[]>> = {
  PAYOUT_SENDING: ['PAYOUT_SENT', 'FAILED', 'PAYOUT_REVIEW'],
  PAYOUT_SENT: ['SENDING', 'PAYOUT_SET', 'FAILED', 'PAYOUT_REVIEW'],
  PAYOUT_SET: ['SENDING', 'FAILED'],
  PAYOUT_REVIEW: ['FAILED'],
  SENDING: ['SENT', 'FAILED', 'NEEDS_REVIEW'],
  SENT: ['COMPLETED', 'FAILED', 'NEEDS_REVIEW'],
  NEEDS_REVIEW: ['COMPLETED', 'FAILED'],
  COMPLETED: [],
  FAILED: [],
};

export const WITHDRAW_TERMINAL_STATUSES: readonly WithdrawStatus[] = ['COMPLETED', 'FAILED'];

export function assertWithdrawTransition(from: WithdrawStatus, to: WithdrawStatus): void {
  if (!WITHDRAW_TRANSITIONS[assertWithdrawStatus(from)].includes(assertWithdrawStatus(to))) {
    throw new StoreUsageError(`Lệnh rút không chuyển được từ ${from} sang ${to}.`);
  }
}

export interface WithdrawRequestRecord {
  id: string;
  chain: ChainKey;
  clientRequestId: string;
  amount: string;
  purpose: string;
  note: string | null;
  payoutWallet: string;
  status: WithdrawStatus;
  activeChain: ChainKey | null;
  claimedBlock: string | null;
  txHash: string | null;
  payoutTxHash: string | null;
  reason: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface NewWithdrawRequest {
  id: string;
  chain: ChainKey;
  clientRequestId: string;
  amount: string;
  purpose: string;
  note: string | null;
  payoutWallet: string;
  claimedBlock: string | null;
  createdBy: string;
  status: Extract<WithdrawStatus, 'PAYOUT_SENDING' | 'SENDING'>;
}

export interface WithdrawTransition {
  id: string;
  from: WithdrawStatus;
  to: WithdrawStatus;
  txHash?: string;
  payoutTxHash?: string;
  reason?: string | null;
}

export interface IVaultWithdrawStore {
  createWithdrawRequest(input: NewWithdrawRequest): Promise<WithdrawRequestRecord>;
  findWithdrawRequest(id: string): Promise<WithdrawRequestRecord | null>;
  findWithdrawByClientRequest(input: { chain: ChainKey; clientRequestId: string }): Promise<WithdrawRequestRecord | null>;
  findWithdrawByTxHash(txHash: string): Promise<WithdrawRequestRecord | null>;
  transitionWithdrawRequest(input: WithdrawTransition): Promise<WithdrawRequestRecord | null>;
  listWithdrawRequests(options: {
    chain: ChainKey;
    createdBy?: string;
    statuses?: readonly WithdrawStatus[];
    limit?: number;
  }): Promise<WithdrawRequestRecord[]>;
}
