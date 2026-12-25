'use server';

import { checkPayoutWallet } from '@/lib/bank/payout-wallet';
import {
  cancelWithdrawRequest,
  continueWithdrawRequest,
  createWithdrawRequest,
  listMyWithdrawRequests,
  listWithdrawReviews,
  reconcileWithdrawRequests,
  resolveWithdrawRequest,
} from '@/lib/bank/withdraw.service';

export async function createWithdrawRequestAction(input: unknown) {
  return createWithdrawRequest(input);
}

export async function checkPayoutWalletAction(input: unknown) {
  return checkPayoutWallet(input);
}

export async function continueWithdrawRequestAction(input: unknown) {
  return continueWithdrawRequest(input);
}

export async function cancelWithdrawRequestAction(input: unknown) {
  return cancelWithdrawRequest(input);
}

export async function listMyWithdrawRequestsAction(input: unknown) {
  return listMyWithdrawRequests(input);
}

export async function reconcileAndListMyWithdrawRequestsAction(input: unknown) {
  await reconcileWithdrawRequests(input);
  return listMyWithdrawRequests(input);
}

export async function reconcileWithdrawRequestsAction(input: unknown) {
  return reconcileWithdrawRequests(input);
}

export async function listWithdrawReviewsAction(input: unknown) {
  return listWithdrawReviews(input);
}

export async function resolveWithdrawRequestAction(input: unknown) {
  return resolveWithdrawRequest(input);
}
