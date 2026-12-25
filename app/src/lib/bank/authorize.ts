import 'server-only';

import type { ChainKey } from '@bidv/shared';
import { LedgerError, InvalidAddressError } from '@/lib/ledger';
import { KycProviderError } from '@/lib/providers/kyc';
import { ForbiddenError, assertCan, type Action, type Role } from '@/lib/rbac';
import { currentRole } from '@/lib/rbac/session';
import { SignerUnavailableError } from '@/lib/signer';
import { getStore } from '@/lib/store';
import { err, type Result } from './result';
import { WalletNotBoundError } from './wallet-owner';

export function toResult<T>(error: unknown): Result<T> {
  if (error instanceof ForbiddenError) return err('FORBIDDEN', error.message);
  if (error instanceof InvalidAddressError) return err('VALIDATION', error.message);
  if (error instanceof SignerUnavailableError) return err('SIGNER', error.message);
  if (error instanceof KycProviderError) return err('PROVIDER', error.message);
  if (error instanceof LedgerError) return err('LEDGER', error.message);
  if (error instanceof WalletNotBoundError) return err('WALLET_NOT_BOUND', error.message);
  return err('UNKNOWN', error instanceof Error ? error.message : 'Lỗi không xác định.');
}

export async function authorize(
  action: Action,
  target: string | null,
  chain: ChainKey | null,
  check: (role: Role, action: Action) => void = assertCan,
): Promise<Role> {
  const role = await currentRole();
  const store = getStore();
  try {
    check(role, action);
  } catch (error) {
    await store.appendAudit({
      actorRole: role,
      action,
      target,
      outcome: 'DENIED',
      detail: error instanceof Error ? error.message : null,
      chain,
    });
    throw error;
  }
  await store.appendAudit({
    actorRole: role,
    action,
    target,
    outcome: 'ALLOWED',
    detail: null,
    chain,
  });
  return role;
}
