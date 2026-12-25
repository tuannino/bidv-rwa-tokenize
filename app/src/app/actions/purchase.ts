'use server';

import {
  executeOrder,
  listOrders,
  placeOrder,
  preparePermit,
  previewPurchase,
} from '@/lib/bank/purchase.service';

export async function previewPurchaseAction(input: unknown) {
  return previewPurchase(input);
}

export async function placeOrderAction(input: unknown) {
  return placeOrder(input);
}

export async function preparePermitAction(input: unknown) {
  return preparePermit(input);
}

export async function executeOrderAction(input: unknown) {
  return executeOrder(input);
}

export async function listOrdersAction(input: unknown) {
  return listOrders(input);
}
