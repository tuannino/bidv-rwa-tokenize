import 'server-only';

import { privateKeyToAccount } from 'viem/accounts';
import type { Account, Hex } from 'viem';
import type { ChainKey } from '@bidv/shared';
import { signerPrivateKeyFor } from '@/lib/config/env';
import { SignerUnavailableError, type ISigner } from './signer.port';

export function createServerSigner(chain: ChainKey = 'hardhat-local'): ISigner {
  let account: Account | undefined;

  const resolve = (): Account => {
    if (account) return account;
    if (chain === 'mock') {
      account = { address: '0x0000000000000000000000000000000000000001', type: 'json-rpc' };
      return account;
    }
    const key = signerPrivateKeyFor(chain);
    if (!key) {
      throw new SignerUnavailableError(
        'server',
        `Thiếu khóa ký cho chain "${chain}". Cách sửa: đặt SERVER_SIGNER_PRIVATE_KEY ` +
          `(dùng chung) hoặc SERVER_SIGNER_PRIVATE_KEY_${chain.replace(/-/g, '_').toUpperCase()} ` +
          `(riêng cho chain này) trong app/.env.local.`,
      );
    }
    account = privateKeyToAccount(key as Hex);
    return account;
  };

  return {
    kind: 'server',
    async getAddress() {
      return resolve().address;
    },
    async getAccount() {
      return resolve();
    },
  };
}
