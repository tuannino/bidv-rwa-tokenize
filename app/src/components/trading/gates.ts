import type { OrderView } from '@/lib/bank/purchase.service';
import type { SettlementStepState } from '@/lib/bank/settlement-steps';
import type { QuantityCap, TradeCondition } from '@/lib/bank/trade.service';
import type { OrderSide, OrderStatus } from '@/lib/store/order.store.port';

export const SIDE_LABELS: Record<OrderSide, string> = { BUY: 'Mua', SELL: 'Bán' };

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Đã đặt',
  CHECKING: 'Đang kiểm tra',
  EXECUTING: 'Đang quyết toán',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Bị từ chối',
  FAILED: 'Thất bại',
  EXPIRED: 'Hết hạn',
};

export const STEP_STATE_LABELS: Record<SettlementStepState, string> = {
  done: 'Xong',
  current: 'Đang xử lý',
  pending: 'Chưa tới',
  failed: 'Dừng ở bước này',
};

export const WALLET_NOT_BOUND_REASON = 'Ví chưa được định danh';

export function parseQuantity(input: string): bigint | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = BigInt(trimmed);
  return value > 0n ? value : null;
}

export function quantityBlockReason(
  input: string,
  side: OrderSide,
  caps: Record<OrderSide, QuantityCap> | null,
  walletBound = true,
): string | null {
  if (!walletBound) return WALLET_NOT_BOUND_REASON;
  if (input.trim() === '') return 'Nhập số lượng token.';
  const amount = parseQuantity(input);
  if (amount === null) return 'Số lượng phải là số nguyên lớn hơn 0.';
  if (!caps) return 'Chưa đọc được trần số lượng, chờ hệ thống tải xong.';
  const cap = caps[side];
  if (amount > BigInt(cap.max)) return `Vượt trần được phép. ${cap.reason}`;
  return null;
}

export type TradePreviewState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | {
      kind: 'checked';
      side: OrderSide;
      wptAmount: string;
      vndAmount: string;
      conditions: TradeCondition[];
      canConfirm: boolean;
    }
  | { kind: 'error'; message: string; notBound?: boolean };

export function confirmBlockReason(
  input: string,
  side: OrderSide,
  caps: Record<OrderSide, QuantityCap> | null,
  preview: TradePreviewState,
  tradeBlocked = false,
  walletBound = true,
): string | null {
  if (tradeBlocked) return 'Giao dịch đang tạm dừng theo đợt thu hồi.';
  const quantity = quantityBlockReason(input, side, caps, walletBound);
  if (quantity) return quantity;
  if (preview.kind === 'idle' || preview.kind === 'loading') return 'Đang kiểm tra điều kiện trước lệnh.';
  if (preview.kind === 'error') return preview.message;
  const amount = parseQuantity(input)!.toString();
  if (preview.side !== side || preview.wptAmount !== amount) return 'Đang kiểm tra điều kiện trước lệnh.';
  const failed = preview.conditions.filter((c) => !c.passed).map((c) => c.label);
  if (failed.length > 0) return `Chưa đạt điều kiện: ${failed.join(', ')}.`;
  return preview.canConfirm ? null : 'Chưa đạt đủ điều kiện trước lệnh.';
}

export interface OrderFilters {
  orderId: string;
  side: '' | OrderSide;
  status: '' | OrderStatus;
  fromDate: string;
  toDate: string;
}

export const EMPTY_FILTERS: OrderFilters = { orderId: '', side: '', status: '', fromDate: '', toDate: '' };

export function orderQueryOf(chain: string, investorWallet: string, filters: OrderFilters) {
  return {
    chain,
    investorWallet,
    ...(filters.orderId.trim() ? { orderId: filters.orderId.trim() } : {}),
    ...(filters.side ? { side: filters.side } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.fromDate ? { fromDate: filters.fromDate } : {}),
    ...(filters.toDate ? { toDate: filters.toDate } : {}),
    limit: 200,
  };
}

export function unitPriceOf(order: Pick<OrderView, 'wptAmount' | 'vndAmount'>): string {
  const amount = BigInt(order.wptAmount);
  return amount > 0n ? (BigInt(order.vndAmount) / amount).toString() : '0';
}

export const ORDER_COLUMNS = [
  'id',
  'createdAt',
  'side',
  'wptAmount',
  'price',
  'vndAmount',
  'status',
  'updatedAt',
] as const;
export type OrderColumn = (typeof ORDER_COLUMNS)[number];
export type SortDirection = 'asc' | 'desc';

const compareBigint = (a: string, b: string) => {
  const x = BigInt(a);
  const y = BigInt(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

function compareBy(column: OrderColumn, a: OrderView, b: OrderView): number {
  switch (column) {
    case 'id':
      return a.id.localeCompare(b.id);
    case 'createdAt':
      return a.createdAt.localeCompare(b.createdAt);
    case 'updatedAt':
      return a.updatedAt.localeCompare(b.updatedAt);
    case 'side':
      return a.side.localeCompare(b.side);
    case 'status':
      return ORDER_STATUS_LABELS[a.status].localeCompare(ORDER_STATUS_LABELS[b.status], 'vi');
    case 'wptAmount':
      return compareBigint(a.wptAmount, b.wptAmount);
    case 'vndAmount':
      return compareBigint(a.vndAmount, b.vndAmount);
    case 'price':
      return compareBigint(unitPriceOf(a), unitPriceOf(b));
  }
}

export function sortOrders(rows: readonly OrderView[], column: OrderColumn, direction: SortDirection): OrderView[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => sign * compareBy(column, a, b) || a.id.localeCompare(b.id));
}

export const isSettled = (order: Pick<OrderView, 'settlement'>) => order.settlement.outcome !== 'PENDING';
