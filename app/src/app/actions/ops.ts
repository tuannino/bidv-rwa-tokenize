'use server';

import { getOpsOrderDetail, listOpsOrders } from '@/lib/bank/ops-transactions.service';

export async function listOpsOrdersAction(input: unknown) {
  return listOpsOrders(input);
}

export async function getOpsOrderDetailAction(input: unknown) {
  return getOpsOrderDetail(input);
}
