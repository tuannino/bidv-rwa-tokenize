'use server';

import { getOrderDetail, getTradeContext, previewTrade } from '@/lib/bank/trade.service';

export async function getTradeContextAction(input: unknown) {
  return getTradeContext(input);
}

export async function previewTradeAction(input: unknown) {
  return previewTrade(input);
}

export async function getOrderDetailAction(input: unknown) {
  return getOrderDetail(input);
}
