import 'server-only';

import { PUBLIC_SAMPLE_WALLETS, type ChainKey } from '@bidv/shared';
import { can, type Action, type Role } from '@/lib/rbac';
import { currentActorId } from '@/lib/rbac/session';
import { getStore, getWalletBindingStore } from '@/lib/store';
import { findCustomerProfile, listCustomerProfiles, type CustomerAccountProfile } from './account-profile.service';

export const SAMPLE_WALLET_CHAINS: readonly ChainKey[] = ['mock', 'hardhat-local'];

export const usesSampleWallets = (chain: ChainKey): boolean => SAMPLE_WALLET_CHAINS.includes(chain);

export function isPublicSampleWallet(wallet: string): boolean {
  const key = wallet.toLowerCase();
  return PUBLIC_SAMPLE_WALLETS.some((sample) => sample.toLowerCase() === key);
}

export const holdsOwnWallet = (role: Role): boolean => can(role, 'wallet:connect');

export const WALLET_NOT_BOUND_MESSAGE = 'Ví chưa được định danh';

export class WalletNotBoundError extends Error {
  constructor() {
    super(WALLET_NOT_BOUND_MESSAGE);
    this.name = 'WalletNotBoundError';
  }
}

export async function resolveWalletOwner(chain: ChainKey, wallet: string): Promise<CustomerAccountProfile | null> {
  const binding = await getWalletBindingStore().findByWallet(chain, wallet);
  if (binding) return findCustomerProfile(binding.actorId);
  if (!usesSampleWallets(chain)) return null;
  const key = wallet.toLowerCase();
  return listCustomerProfiles().find((profile) => profile.wallet.toLowerCase() === key) ?? null;
}

export async function assertOwnWallet(input: {
  role: Role;
  actorId: string;
  chain: ChainKey;
  wallet: string;
  audit?: { action: Action };
}): Promise<void> {
  if (!holdsOwnWallet(input.role)) return;
  const owner = await resolveWalletOwner(input.chain, input.wallet);
  if (owner?.actorId === input.actorId) return;
  if (input.audit) {
    await getStore().appendAudit({
      actorRole: input.role,
      action: input.audit.action,
      target: input.wallet,
      outcome: 'DENIED',
      detail: WALLET_NOT_BOUND_MESSAGE,
      chain: input.chain,
    });
  }
  throw new WalletNotBoundError();
}

export async function assertSessionWallet(input: {
  role: Role;
  chain: ChainKey;
  wallet: string;
  audit?: { action: Action };
}): Promise<void> {
  if (!holdsOwnWallet(input.role)) return;
  await assertOwnWallet({ ...input, actorId: await currentActorId(input.role) });
}
