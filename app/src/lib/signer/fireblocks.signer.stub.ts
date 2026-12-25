import type { Account } from 'viem';
import { SignerUnavailableError, type ISigner } from './signer.port';

export function createFireblocksSigner(): ISigner {
  const notImplemented = (): never => {
    throw new SignerUnavailableError(
      'fireblocks',
      'Fireblocks signer chưa hiện thực (Phase 5). Dùng SIGNER_KIND=server cho PoC.',
    );
  };

  return {
    kind: 'fireblocks',
    async getAddress() {
      return notImplemented();
    },
    async getAccount(): Promise<Account> {
      return notImplemented();
    },
  };
}
