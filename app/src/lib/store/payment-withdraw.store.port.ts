import type { ChainKey } from '@bidv/shared';
import { assertStatus, StoreUsageError, type StoreKind } from './store.errors';

export const PAYMENT_WITHDRAW_STATUSES = [
  'CREATED',
  'SENDING',
  'SUBMITTED',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type PaymentWithdrawStatus = (typeof PAYMENT_WITHDRAW_STATUSES)[number];

export const assertPaymentWithdrawStatus = (value: string): PaymentWithdrawStatus =>
  assertStatus('PaymentWithdrawRequest', PAYMENT_WITHDRAW_STATUSES, value);

export const PAYMENT_WITHDRAW_TRANSITIONS: Readonly<Record<PaymentWithdrawStatus, readonly PaymentWithdrawStatus[]>> = {
  CREATED: ['SENDING', 'CANCELLED'],
  SENDING: ['SUBMITTED', 'COMPLETED', 'CANCELLED', 'EXPIRED'],
  SUBMITTED: ['COMPLETED', 'FAILED'],
  COMPLETED: [],
  FAILED: ['COMPLETED'],
  CANCELLED: ['COMPLETED'],
  EXPIRED: ['COMPLETED'],
};

export const PAYMENT_WITHDRAW_PENDING_STATUSES: readonly PaymentWithdrawStatus[] = ['CREATED', 'SENDING', 'SUBMITTED'];

export const PAYMENT_WITHDRAW_NEGATIVE_STATUSES: readonly PaymentWithdrawStatus[] = ['FAILED', 'CANCELLED', 'EXPIRED'];

export function assertPaymentWithdrawTransition(from: PaymentWithdrawStatus, to: PaymentWithdrawStatus): void {
  if (!PAYMENT_WITHDRAW_TRANSITIONS[assertPaymentWithdrawStatus(from)].includes(assertPaymentWithdrawStatus(to))) {
    throw new StoreUsageError(`Lệnh rút VNDB không chuyển được từ ${from} sang ${to}.`);
  }
}

export const activeWalletKey = (chain: ChainKey, wallet: string) => `${chain}:${wallet.toLowerCase()}`;

export interface PaymentWithdrawRecord {
  id: string;
  chain: ChainKey;
  clientRequestId: string;
  actorId: string;
  fromWallet: string;
  fromWalletKey: string;
  toWallet: string;
  amount: string;
  purpose: string;
  note: string | null;
  status: PaymentWithdrawStatus;
  activeWallet: string | null;
  createdBlock: string | null;
  submittedTxHash: string | null;
  submittedAt: string | null;
  sendingAt: string | null;
  completedTxHash: string | null;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface NewPaymentWithdraw {
  id: string;
  chain: ChainKey;
  clientRequestId: string;
  actorId: string;
  fromWallet: string;
  toWallet: string;
  amount: string;
  purpose: string;
  note: string | null;
  createdBlock: string | null;
}

export interface PaymentWithdrawTransition {
  id: string;
  from: PaymentWithdrawStatus;
  to: PaymentWithdrawStatus;
  submittedTxHash?: string;
  completedTxHash?: string;
  reason?: string | null;
}

export interface ListPaymentWithdrawOptions {
  statuses?: readonly PaymentWithdrawStatus[];
  since?: Date;
  sentOnly?: boolean;
  limit: number;
}

export interface IPaymentWithdrawStore {
  readonly kind: StoreKind;

  create(input: NewPaymentWithdraw): Promise<PaymentWithdrawRecord>;
  findById(id: string): Promise<PaymentWithdrawRecord | null>;
  findByClientRequest(input: { chain: ChainKey; wallet: string; clientRequestId: string }): Promise<PaymentWithdrawRecord | null>;
  findActive(chain: ChainKey, wallet: string): Promise<PaymentWithdrawRecord | null>;
  listByWallet(chain: ChainKey, wallet: string, options: ListPaymentWithdrawOptions): Promise<PaymentWithdrawRecord[]>;
  findByCompletedTx(chain: ChainKey, txHash: string): Promise<PaymentWithdrawRecord | null>;
  transition(input: PaymentWithdrawTransition): Promise<PaymentWithdrawRecord | null>;
  noteReason(input: { id: string; reason: string }): Promise<void>;
}
