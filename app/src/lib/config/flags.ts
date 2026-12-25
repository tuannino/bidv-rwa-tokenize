import 'server-only';

import { CHAIN_ORDER, CHAINS, type ChainKey } from '@bidv/shared';
import type { Role } from '@/lib/rbac';
import { canMintDemoPayment, canMintDemoToken } from '@/lib/rbac/demo-payment';
import { currentRole } from '@/lib/rbac/session';
import type { Channel } from '@/lib/session/channel';
import { currentChannel } from '@/lib/session/current-channel';
import { serverEnv } from './env';

export interface ChainOption {
  key: ChainKey;
  label: string;
  hint: string;
  selectable: boolean;
  disabledReason?: string;
}

export interface PublicConfig {
  defaultChain: ChainKey;
  chains: ChainOption[];
  mocks: {
    kyc: boolean;
    oracle: boolean;
    corebank: boolean;
    db: boolean;
  };
  role: Role;
  channel: Channel;
  demoPaymentMint: boolean;
  demoTokenMint: boolean;
}

function reasonUnavailable(key: ChainKey): string | undefined {
  const env = serverEnv();
  const info = CHAINS[key];

  if (!info.implemented) return 'Chưa hiện thực (adapter stub), để Phase 7.';

  if (key === 'hardhat-local' && !env.rpcHardhat && !info.defaultRpcUrl) {
    return 'Thiếu RPC, đặt NEXT_PUBLIC_RPC_HARDHAT.';
  }
  if (key === 'evm' && !env.rpcEvm) {
    return 'Thiếu RPC testnet, đặt NEXT_PUBLIC_RPC_EVM (Phase 6).';
  }
  return undefined;
}

export async function publicConfig(): Promise<PublicConfig> {
  const env = serverEnv();
  const [role, channel] = await Promise.all([currentRole(), currentChannel()]);

  const chains: ChainOption[] = CHAIN_ORDER.map((key) => {
    const info = CHAINS[key];
    const disabledReason = reasonUnavailable(key);
    return {
      key,
      label: info.label,
      hint: info.hint,
      selectable: disabledReason === undefined,
      disabledReason,
    };
  });

  const defaultOption = chains.find((option) => option.key === env.defaultChain);
  const defaultChain: ChainKey = defaultOption?.selectable ? env.defaultChain : 'mock';

  return {
    defaultChain,
    chains,
    mocks: {
      kyc: env.useMockKyc,
      oracle: env.useMockOracle,
      corebank: env.useMockCorebank,
      db: env.useMockDb,
    },
    role,
    channel,
    demoPaymentMint: canMintDemoPayment(role),
    demoTokenMint: canMintDemoToken(role),
  };
}
