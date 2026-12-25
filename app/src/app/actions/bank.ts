'use server';

import type { ChainKey } from '@bidv/shared';
import { getIssuanceStatus, issueInitialSupply } from '@/lib/bank/issuance.service';
import {
  listTransactions,
  mintToInvestorDirect,
  onboardInvestor,
  readBalance,
  tokenOverview,
} from '@/lib/bank/mint.service';

export async function onboardInvestorAction(input: unknown) {
  return onboardInvestor(input);
}

export async function mintAction(input: unknown) {
  return mintToInvestorDirect(input);
}

export async function issueInitialSupplyAction(input: unknown) {
  return issueInitialSupply(input);
}

export async function issuanceStatusAction(input: unknown) {
  return getIssuanceStatus(input);
}

export async function readBalanceAction(input: unknown) {
  return readBalance(input);
}

export async function listTransactionsAction(input: unknown) {
  return listTransactions(input);
}

export async function tokenOverviewAction(chain: ChainKey) {
  return tokenOverview(chain);
}
