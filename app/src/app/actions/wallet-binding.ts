'use server';

import { bindProfileWallet, listWalletBindings } from '@/lib/bank/wallet-binding.service';

export async function bindProfileWalletAction(input: unknown) {
  return bindProfileWallet(input);
}

export async function listWalletBindingsAction(input: unknown) {
  return listWalletBindings(input);
}
