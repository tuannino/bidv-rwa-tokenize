'use server';

import {
  getPortfolio,
  getTokenSummary,
  getWalletTransactions,
} from '@/lib/bank/portfolio.service';

export async function getPortfolioAction(input: unknown) {
  return getPortfolio(input);
}

export async function getWalletTransactionsAction(input: unknown) {
  return getWalletTransactions(input);
}

export async function getTokenSummaryAction(chain: unknown) {
  return getTokenSummary(chain);
}
