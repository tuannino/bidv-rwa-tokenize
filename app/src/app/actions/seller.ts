'use server';

import { getSellerOverview, listSellerTransactions } from '@/lib/bank/seller.service';

export async function getSellerOverviewAction(input: unknown) {
  return getSellerOverview(input);
}

export async function listSellerTransactionsAction(input: unknown) {
  return listSellerTransactions(input);
}
