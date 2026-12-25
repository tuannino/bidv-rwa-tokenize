import { z } from 'zod';
import type { ChainKey } from '@bidv/shared';
import type { Role } from '@/lib/rbac';
import { assertStatus, type StoreKind } from './store.errors';

export const ORDER_STATUSES = [
  'PLACED',
  'CHECKING',
  'EXECUTING',
  'COMPLETED',
  'REJECTED',
  'FAILED',
  'EXPIRED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const assertOrderStatus = (value: string): OrderStatus =>
  assertStatus('PurchaseOrder', ORDER_STATUSES, value);

export const ORDER_SIDES = ['BUY', 'SELL'] as const;
export type OrderSide = (typeof ORDER_SIDES)[number];

export const assertOrderSide = (value: string): OrderSide =>
  assertStatus('PurchaseOrder', ORDER_SIDES, value);

export const ORDER_STATUS_STAMPS: Partial<
  Record<OrderStatus, 'checkingAt' | 'reconciledAt' | 'completedAt'>
> = {
  CHECKING: 'checkingAt',
  EXECUTING: 'reconciledAt',
  COMPLETED: 'completedAt',
};

export interface OrderRecord {
  id: string;
  chain: ChainKey;
  investorWallet: string;
  clientRequestId: string;
  side: OrderSide;
  wptAmount: string;
  vndAmount: string;
  status: OrderStatus;
  txHash: string | null;
  reason: string | null;
  actorRole: Role;
  checkingAt: string | null;
  reconciledAt: string | null;
  settlingAt: string | null;
  completedAt: string | null;
  permit: OrderPermit | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderPermit {
  token: `0x${string}`;
  spender: `0x${string}`;
  value: bigint;
  deadline: bigint;
  nonce: bigint;
  v: number;
  r: `0x${string}`;
  s: `0x${string}`;
}

const lowerAddress = z.string().regex(/^0x[0-9a-f]{40}$/);
const lowerBytes32 = z.string().regex(/^0x[0-9a-f]{64}$/);
const decimal = z.string().regex(/^\d{1,78}$/);

const storedOrderPermitSchema = z
  .object({
    token: lowerAddress,
    spender: lowerAddress,
    value: decimal,
    deadline: decimal,
    nonce: decimal,
    v: z.number().int().min(0).max(255),
    r: lowerBytes32,
    s: lowerBytes32,
  })
  .strict();

export type StoredOrderPermit = z.infer<typeof storedOrderPermitSchema>;

export function encodeOrderPermit(permit: OrderPermit): StoredOrderPermit {
  return storedOrderPermitSchema.parse({
    token: permit.token.toLowerCase(),
    spender: permit.spender.toLowerCase(),
    value: permit.value.toString(),
    deadline: permit.deadline.toString(),
    nonce: permit.nonce.toString(),
    v: permit.v,
    r: permit.r.toLowerCase(),
    s: permit.s.toLowerCase(),
  });
}

export function decodeOrderPermit(raw: unknown, orderId: string): OrderPermit | null {
  if (raw === null || raw === undefined) return null;
  const parsed = storedOrderPermitSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(
      `[order-store] lệnh ${orderId}: cột permit sai khuôn, coi như lệnh không có chữ ký ủy quyền.`,
    );
    return null;
  }
  const p = parsed.data;
  return {
    token: p.token as `0x${string}`,
    spender: p.spender as `0x${string}`,
    value: BigInt(p.value),
    deadline: BigInt(p.deadline),
    nonce: BigInt(p.nonce),
    v: p.v,
    r: p.r as `0x${string}`,
    s: p.s as `0x${string}`,
  };
}

export interface NewOrder {
  chain: ChainKey;
  investorWallet: string;
  clientRequestId?: string;
  side?: OrderSide;
  wptAmount: string;
  vndAmount: string;
  actorRole: Role;
  status?: OrderStatus;
  permit?: OrderPermit | null;
}

export interface OrderTransition {
  id: string;
  from: readonly OrderStatus[];
  to: OrderStatus;
  txHash?: string | null;
  reason?: string | null;
  requireEmptyTxHash?: boolean;
}

export interface OrderListOptions {
  chain?: ChainKey;
  investorWallet?: string;
  status?: OrderStatus;
  side?: OrderSide;
  id?: string;
  search?: string;
  createdFrom?: string;
  createdTo?: string;
  limit?: number;
  offset?: number;
}

export interface CompletedSummary {
  count: number;
  wptAmount: string;
  vndAmount: string;
}

export interface IOrderStore {
  readonly kind: StoreKind;

  createOrder(order: NewOrder): Promise<OrderRecord>;
  findOrder(id: string): Promise<OrderRecord | null>;
  findOrderByClientRequest(input: {
    investorWallet: string;
    clientRequestId: string;
  }): Promise<OrderRecord | null>;

  transitionOrder(transition: OrderTransition): Promise<OrderRecord | null>;

  attachOrderTxHash(input: { id: string; txHash: string }): Promise<OrderRecord | null>;

  listOrders(options?: OrderListOptions): Promise<OrderRecord[]>;

  countOrders(options?: Omit<OrderListOptions, 'limit' | 'offset'>): Promise<number>;

  listOrderInvestors(options?: { chain?: ChainKey }): Promise<string[]>;

  summarizeCompleted(input: {
    chain?: ChainKey;
    from: string;
    to: string;
  }): Promise<Record<OrderSide, CompletedSummary>>;

  expireOrders(input: { createdBefore: string; reason?: string }): Promise<number>;
}
