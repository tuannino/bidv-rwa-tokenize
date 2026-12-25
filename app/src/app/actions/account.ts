'use server';

import { getAccountWallet } from '@/lib/bank/account-profile.service';

export async function getAccountWalletAction(input: unknown) {
  return getAccountWallet(input);
}
