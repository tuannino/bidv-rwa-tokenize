import 'server-only';

import type { ChainKey } from '@bidv/shared';
import { createFireblocksSigner } from './fireblocks.signer.stub';
import { createServerSigner } from './server.signer';
import type { ISigner, SignerKind } from './signer.port';

export { SignerUnavailableError, type ISigner, type SignerKind } from './signer.port';
export { createWalletSigner } from './wallet.signer';

const cache = new Map<string, ISigner>();

export function getSigner(
  kind: Exclude<SignerKind, 'wallet'> = 'server',
  chain: ChainKey = 'hardhat-local',
): ISigner {
  const cacheKey = `${kind}:${chain}`;
  const existing = cache.get(cacheKey);
  if (existing) return existing;

  const signer = kind === 'fireblocks' ? createFireblocksSigner() : createServerSigner(chain);
  cache.set(cacheKey, signer);
  return signer;
}

export function getBankSigner(chain: ChainKey = 'hardhat-local'): ISigner {
  const kind = process.env.SIGNER_KIND === 'fireblocks' ? 'fireblocks' : 'server';
  return getSigner(kind, chain);
}

export function resetSignerCache(): void {
  cache.clear();
}
