import type { SettlementStepState } from '@/lib/bank/settlement-steps';
import type { OrderStatus } from '@/lib/store/order.store.port';

export type StatusTone = 'ok' | 'warn' | 'bad' | 'info';

const ORDER_STATUS_TONES: Record<OrderStatus, StatusTone> = {
  PLACED: 'warn',
  CHECKING: 'warn',
  EXECUTING: 'warn',
  COMPLETED: 'ok',
  REJECTED: 'bad',
  FAILED: 'bad',
  EXPIRED: 'info',
};

export function orderStatusTone(status: OrderStatus): StatusTone {
  return ORDER_STATUS_TONES[status];
}

export type StepTone = 'ok' | 'warn' | 'bad' | 'muted';

const STEP_TONES: Record<SettlementStepState, StepTone> = {
  done: 'ok',
  current: 'warn',
  failed: 'bad',
  pending: 'muted',
};

export function settlementStepTone(state: SettlementStepState): StepTone {
  return STEP_TONES[state];
}
