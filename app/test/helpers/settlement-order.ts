import { randomUUID } from 'node:crypto';
import type { ILedgerPort, SettlementOrder } from '@/lib/ledger/ledger.port';

export async function settlementOrder(
  ledger: ILedgerPort,
  investor: string,
  wptAmount: bigint,
  overrides: Partial<Pick<SettlementOrder, 'orderId' | 'vndAmount'>> = {},
): Promise<SettlementOrder> {
  return {
    orderId: overrides.orderId ?? randomUUID(),
    investor,
    wptAmount,
    vndAmount: overrides.vndAmount ?? (wptAmount > 0n ? await ledger.quotePurchase(wptAmount) : 0n),
  };
}
