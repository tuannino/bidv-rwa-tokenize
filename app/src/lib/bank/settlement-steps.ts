import type { OrderRecord, OrderSide, OrderStatus } from '@/lib/store/order.store.port';

export const SETTLEMENT_STEP_IDS = [
  'created',
  'checking',
  'reconciling',
  'settling',
  'completed',
] as const;
export type SettlementStepId = (typeof SETTLEMENT_STEP_IDS)[number];

export const SETTLEMENT_STEP_LABELS: Record<SettlementStepId, string> = {
  created: 'Tạo lệnh',
  checking: 'Kiểm tra',
  reconciling: 'Đối chiếu số dư',
  settling: 'Quyết toán',
  completed: 'Hoàn tất',
};

export type SettlementStepState = 'done' | 'current' | 'pending' | 'failed';

export interface SettlementStepView {
  id: SettlementStepId;
  label: string;
  state: SettlementStepState;
  at: string | null;
}

const PROGRESS: Record<OrderStatus, { done: number; next: 'current' | 'failed' | 'pending' }> = {
  PLACED: { done: 1, next: 'pending' },
  CHECKING: { done: 1, next: 'current' },
  EXECUTING: { done: 3, next: 'current' },
  COMPLETED: { done: 5, next: 'pending' },
  REJECTED: { done: 1, next: 'failed' },
  EXPIRED: { done: 1, next: 'failed' },
  FAILED: { done: 3, next: 'failed' },
};

const stampOf = (order: OrderRecord, id: SettlementStepId): string | null => {
  switch (id) {
    case 'created':
      return order.createdAt;
    case 'checking':
      return order.checkingAt;
    case 'reconciling':
      return order.reconciledAt;
    case 'settling':
      return order.settlingAt;
    case 'completed':
      return order.completedAt;
  }
};

export function toSettlementSteps(order: OrderRecord): SettlementStepView[] {
  const { done, next } = PROGRESS[order.status];
  return SETTLEMENT_STEP_IDS.map((id, index) => {
    let state: SettlementStepState = 'pending';
    if (index < done) state = 'done';
    else if (index === done) state = next;
    let at: string | null = null;
    if (state === 'failed') at = order.updatedAt;
    else if (state !== 'pending') at = stampOf(order, id);
    return { id, label: SETTLEMENT_STEP_LABELS[id], state, at };
  });
}

export interface SettlementEntry {
  account: 'INVESTOR' | 'SELLER';
  asset: 'WPT' | 'VNDB';
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
}

export interface SettlementView {
  atomic: true;
  entries: SettlementEntry[];
  outcome: 'APPLIED' | 'NONE_APPLIED' | 'PENDING';
  rule: string;
}

export const SETTLEMENT_RULE =
  'Quyết toán là một bước duy nhất: bốn bút toán nằm trong cùng một giao dịch, cùng thành công hoặc cùng huỷ.';

const OUTCOME: Record<OrderStatus, SettlementView['outcome']> = {
  PLACED: 'PENDING',
  CHECKING: 'PENDING',
  EXECUTING: 'PENDING',
  COMPLETED: 'APPLIED',
  REJECTED: 'NONE_APPLIED',
  EXPIRED: 'NONE_APPLIED',
  FAILED: 'NONE_APPLIED',
};

function entriesOf(side: OrderSide, wptAmount: string, vndAmount: string): SettlementEntry[] {
  const investorPays = side === 'BUY' ? 'VNDB' : 'WPT';
  const investorGets = side === 'BUY' ? 'WPT' : 'VNDB';
  const amountOf = (asset: 'WPT' | 'VNDB') => (asset === 'WPT' ? wptAmount : vndAmount);
  return [
    { account: 'INVESTOR', asset: investorPays, direction: 'DEBIT', amount: amountOf(investorPays) },
    { account: 'SELLER', asset: investorPays, direction: 'CREDIT', amount: amountOf(investorPays) },
    { account: 'SELLER', asset: investorGets, direction: 'DEBIT', amount: amountOf(investorGets) },
    { account: 'INVESTOR', asset: investorGets, direction: 'CREDIT', amount: amountOf(investorGets) },
  ];
}

export function toSettlementView(order: OrderRecord): SettlementView {
  return {
    atomic: true,
    entries: entriesOf(order.side, order.wptAmount, order.vndAmount),
    outcome: OUTCOME[order.status],
    rule: SETTLEMENT_RULE,
  };
}
