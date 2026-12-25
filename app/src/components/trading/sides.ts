import type { OrderSide } from '@/lib/store/order.store.port';

export function tradeSides(sellEnabled: boolean): OrderSide[] {
  return sellEnabled ? ['BUY', 'SELL'] : ['BUY'];
}
