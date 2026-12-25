import 'server-only';

import { randomUUID } from 'node:crypto';
import { memoryState } from './memory.state';
import {
  assertOrderSide,
  assertOrderStatus,
  decodeOrderPermit,
  encodeOrderPermit,
  ORDER_SIDES,
  ORDER_STATUS_STAMPS,
  type CompletedSummary,
  type IOrderStore,
  type NewOrder,
  type OrderRecord,
  type OrderListOptions,
  type OrderSide,
  type OrderTransition,
} from './order.store.port';
import { assertAmount, StoreUsageError, UniqueConstraintError } from './store.errors';

interface OrderState {
  orders: OrderRecord[];
}

const state = (): OrderState => memoryState('order', () => ({ orders: [] }));

const newestFirst = (a: OrderRecord, b: OrderRecord) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

const sameWallet = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function filteredOrders(options: Omit<OrderListOptions, 'limit' | 'offset'>): OrderRecord[] {
  const { chain, investorWallet, status, side, id, search, createdFrom, createdTo } = options;
  const from = createdFrom === undefined ? null : parseInstant('createdFrom', createdFrom);
  const to = createdTo === undefined ? null : parseInstant('createdTo', createdTo);
  const kind = side === undefined ? undefined : assertOrderSide(side);
  const needle = search?.trim().toLowerCase();
  return state()
    .orders.filter((order) => (chain ? order.chain === chain : true))
    .filter((order) => (investorWallet ? sameWallet(order.investorWallet, investorWallet) : true))
    .filter((order) => (status ? order.status === status : true))
    .filter((order) => (kind ? order.side === kind : true))
    .filter((order) => (id ? order.id === id : true))
    .filter((order) =>
      needle
        ? order.id.toLowerCase().includes(needle) || order.investorWallet.toLowerCase().includes(needle)
        : true,
    )
    .filter((order) => (from === null ? true : Date.parse(order.createdAt) >= from))
    .filter((order) => (to === null ? true : Date.parse(order.createdAt) < to));
}

const parseInstant = (field: string, value: string): number => {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) {
    throw new StoreUsageError(`"${field}" không phải mốc thời gian đọc được: "${value}".`);
  }
  return ms;
};

function assertTxHashFree(txHash: string | null | undefined, ownerId: string): void {
  if (txHash === null || txHash === undefined) return;
  const clash = state().orders.find((order) => order.txHash === txHash && order.id !== ownerId);
  if (!clash) return;
  throw new UniqueConstraintError(
    'PurchaseOrder',
    ['txHash'],
    `Mã giao dịch này đã gắn cho lệnh "${clash.id}".`,
  );
}

export function createMemoryOrderStore(): IOrderStore {
  return {
    kind: 'memory',

    async createOrder(order: NewOrder): Promise<OrderRecord> {
      const status = assertOrderStatus(order.status ?? 'PLACED');
      const clientRequestId = order.clientRequestId ?? randomUUID();
      const duplicate = state().orders.find(
        (existing) =>
          existing.investorWallet === order.investorWallet &&
          existing.clientRequestId === clientRequestId,
      );
      if (duplicate) {
        throw new UniqueConstraintError(
          'PurchaseOrder',
          ['investorWallet', 'clientRequestId'],
          `Mã yêu cầu đã thuộc lệnh "${duplicate.id}".`,
        );
      }
      const now = new Date().toISOString();
      const id = randomUUID();
      const permit = order.permit
        ? decodeOrderPermit(JSON.parse(JSON.stringify(encodeOrderPermit(order.permit))), id)
        : null;
      const record: OrderRecord = {
        id,
        chain: order.chain,
        investorWallet: order.investorWallet,
        clientRequestId,
        side: assertOrderSide(order.side ?? 'BUY'),
        wptAmount: assertAmount('wptAmount', order.wptAmount),
        vndAmount: assertAmount('vndAmount', order.vndAmount),
        status,
        txHash: null,
        reason: null,
        actorRole: order.actorRole,
        checkingAt: null,
        reconciledAt: null,
        settlingAt: null,
        completedAt: null,
        permit,
        createdAt: now,
        updatedAt: now,
      };
      const stamp = ORDER_STATUS_STAMPS[status];
      if (stamp) record[stamp] = now;
      state().orders.push(record);
      return { ...record };
    },

    async findOrder(id) {
      const found = state().orders.find((order) => order.id === id);
      return found ? { ...found } : null;
    },

    async findOrderByClientRequest({ investorWallet, clientRequestId }) {
      const found = state().orders.find(
        (order) =>
          order.investorWallet === investorWallet &&
          order.clientRequestId === clientRequestId,
      );
      return found ? { ...found } : null;
    },

    async transitionOrder(transition: OrderTransition) {
      const to = assertOrderStatus(transition.to);
      const from = transition.from.map((status) => assertOrderStatus(status));

      const found = state().orders.find((order) => order.id === transition.id);
      if (!found || !from.includes(found.status)) return null;
      if (transition.requireEmptyTxHash && found.txHash !== null) return null;

      assertTxHashFree(transition.txHash, found.id);

      const now = new Date().toISOString();
      found.status = to;
      if (transition.txHash !== undefined) found.txHash = transition.txHash;
      if (transition.reason !== undefined) found.reason = transition.reason;
      const stamp = ORDER_STATUS_STAMPS[to];
      if (stamp) found[stamp] = now;
      found.updatedAt = now;
      return { ...found };
    },

    async attachOrderTxHash({ id, txHash }) {
      const found = state().orders.find((order) => order.id === id);
      if (!found || found.status !== 'EXECUTING') return null;

      assertTxHashFree(txHash, found.id);

      const now = new Date().toISOString();
      found.txHash = txHash;
      found.settlingAt = now;
      found.updatedAt = now;
      return { ...found };
    },

    async listOrders(options = {}) {
      const { limit = 50, offset = 0, ...filters } = options;
      return filteredOrders(filters)
        .sort(newestFirst)
        .slice(offset, offset + limit)
        .map((order) => ({ ...order }));
    },

    async countOrders(options = {}) {
      return filteredOrders(options).length;
    },

    async listOrderInvestors({ chain } = {}) {
      const wallets = new Map<string, string>();
      for (const order of state().orders) {
        if (!chain || order.chain === chain) {
          const key = order.investorWallet.toLowerCase();
          if (!wallets.has(key)) wallets.set(key, order.investorWallet);
        }
      }
      return [...wallets.values()].sort((a, b) => a.localeCompare(b));
    },

    async summarizeCompleted({ chain, from, to }) {
      const start = parseInstant('from', from);
      const end = parseInstant('to', to);
      const totals = Object.fromEntries(
        ORDER_SIDES.map((side) => [side, { count: 0, wpt: 0n, vnd: 0n }]),
      ) as Record<OrderSide, { count: number; wpt: bigint; vnd: bigint }>;
      for (const order of state().orders) {
        if (order.status !== 'COMPLETED' || order.completedAt === null) continue;
        if (chain && order.chain !== chain) continue;
        const at = Date.parse(order.completedAt);
        if (at < start || at >= end) continue;
        const bucket = totals[order.side];
        bucket.count += 1;
        bucket.wpt += BigInt(order.wptAmount);
        bucket.vnd += BigInt(order.vndAmount);
      }
      return Object.fromEntries(
        ORDER_SIDES.map((side) => [
          side,
          {
            count: totals[side].count,
            wptAmount: totals[side].wpt.toString(),
            vndAmount: totals[side].vnd.toString(),
          } satisfies CompletedSummary,
        ]),
      ) as Record<OrderSide, CompletedSummary>;
    },

    async expireOrders({ createdBefore, reason }) {
      const cutoff = parseInstant('createdBefore', createdBefore);
      const stale = state().orders.filter(
        (order) => order.status === 'PLACED' && Date.parse(order.createdAt) < cutoff,
      );
      const now = new Date().toISOString();
      for (const order of stale) {
        order.status = 'EXPIRED';
        if (reason !== undefined && order.reason === null) order.reason = reason;
        order.updatedAt = now;
      }
      return stale.length;
    },
  };
}
