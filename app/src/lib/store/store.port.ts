import type { ChainKey, TxStatus } from '@bidv/shared';
import type { Action, Role } from '@/lib/rbac';
import type { StoreKind } from './store.errors';

export interface TxnRecord {
  id: string;
  chain: ChainKey;
  operation: string;
  txHash: string;
  status: TxStatus;
  fromWallet: string | null;
  toWallet: string | null;
  amount: string | null;
  reason: string | null;
  actorRole: Role;
  actorAddress: string | null;
  createdAt: string;
}

export type NewTxn = Omit<TxnRecord, 'id' | 'createdAt'>;

export interface AuditRecord {
  id: string;
  actorRole: Role;
  action: Action | string;
  target: string | null;
  outcome: 'ALLOWED' | 'DENIED' | 'SUCCESS' | 'FAILURE';
  detail: string | null;
  chain: ChainKey | null;
  createdAt: string;
}

export type NewAudit = Omit<AuditRecord, 'id' | 'createdAt'>;

export interface ITxnStore {
  readonly kind: StoreKind;
  saveTxn(txn: NewTxn): Promise<TxnRecord>;
  findTxnByHash(chain: ChainKey, txHash: string): Promise<TxnRecord | null>;
  updateTxnStatus(id: string, status: TxStatus, reason?: string): Promise<void>;
  listTxns(options?: { chain?: ChainKey; wallet?: string; limit?: number }): Promise<TxnRecord[]>;
  appendAudit(entry: NewAudit): Promise<AuditRecord>;
  listAudit(options?: { limit?: number }): Promise<AuditRecord[]>;
}
