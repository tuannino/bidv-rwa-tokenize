import {
  ORDER_SIDES,
  ORDER_STATUSES,
  type OrderSide,
  type OrderStatus,
} from '@/lib/store/order.store.port';

export { ORDER_SIDES, ORDER_STATUSES, type OrderSide, type OrderStatus };

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PLACED: ['CHECKING', 'EXPIRED'],
  CHECKING: ['EXECUTING', 'REJECTED'],
  EXECUTING: ['COMPLETED', 'FAILED', 'CHECKING'],
  COMPLETED: [],
  REJECTED: [],
  FAILED: [],
  EXPIRED: [],
};

export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = ORDER_STATUSES.filter(
  (status) => ORDER_TRANSITIONS[status].length === 0,
);

const ORDER_RANK: Record<OrderStatus, number> = {
  PLACED: 0,
  CHECKING: 1,
  EXECUTING: 2,
  COMPLETED: 3,
  REJECTED: 3,
  FAILED: 3,
  EXPIRED: 3,
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return ORDER_TRANSITIONS[status].length === 0;
}

export function orderRank(status: OrderStatus): number {
  return ORDER_RANK[status];
}

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export class OrderStateError extends Error {
  readonly from: OrderStatus;
  readonly to: OrderStatus;

  constructor(from: OrderStatus, to: OrderStatus) {
    const allowed = ORDER_TRANSITIONS[from];
    super(
      `Lệnh đang ở trạng thái ${from}, không chuyển được sang ${to}. ` +
        (allowed.length === 0
          ? `${from} là trạng thái kết thúc; muốn mua tiếp thì đặt lệnh mới.`
          : `Từ ${from} chỉ đi được tới: ${allowed.join(', ')}.`),
    );
    this.name = 'OrderStateError';
    this.from = from;
    this.to = to;
  }
}

export function assertTransitionOrder(from: OrderStatus, to: OrderStatus): void {
  if (!canTransitionOrder(from, to)) throw new OrderStateError(from, to);
}

export const EXECUTABLE_ORDER_STATUSES: readonly OrderStatus[] = ['PLACED', 'CHECKING'];

export const INTERVENTION_ORDER_STATUSES: readonly OrderStatus[] = ['CHECKING', 'EXECUTING'];

const PAID_PENDING_DELIVERY_PATTERNS: readonly RegExp[] = [
  /PAID/i,
  /PAYMENT/i,
  /AWAITING_TOKEN/i,
  /PENDING_DELIVERY/i,
  /PARTIAL/i,
];

export function findPaidPendingDeliveryStatuses(): readonly string[] {
  return ORDER_STATUSES.filter((status) =>
    PAID_PENDING_DELIVERY_PATTERNS.some((pattern) => pattern.test(status)),
  );
}
