import type { ChainFamily, ChainKey } from './types';

export interface ChainInfo {
  key: ChainKey;
  label: string;
  family: ChainFamily;
  chainId?: number;
  defaultRpcUrl?: string;
  nativeCurrency?: { name: string; symbol: string; decimals: number };
  explorerBaseUrl?: string;
  explorerName?: string;
  implemented: boolean;
  requiresNode: boolean;
  hint: string;
}

export const DEFAULT_CHAIN: ChainKey = 'mock';

export const CHAINS: Record<ChainKey, ChainInfo> = {
  'hardhat-local': {
    key: 'hardhat-local',
    label: 'Private Chain',
    family: 'evm',
    chainId: 31337,
    defaultRpcUrl: 'http://127.0.0.1:8545',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    implemented: true,
    requiresNode: true,
    hint: 'Chain nội bộ cho demo đầy đủ (docker compose up).',
  },
  evm: {
    key: 'evm',
    label: 'EVM Testnet (Sepolia)',
    family: 'evm',
    chainId: 11155111,
    defaultRpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
    nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
    explorerBaseUrl: 'https://sepolia.etherscan.io',
    explorerName: 'Etherscan',
    implemented: true,
    requiresNode: false,
    hint: 'Testnet công khai. Cần địa chỉ contract qua NEXT_PUBLIC_ADDR_EVM_* sau khi deploy.',
  },
  stellar: {
    key: 'stellar',
    label: 'Stellar (Soroban)',
    family: 'stellar',
    implemented: false,
    requiresNode: false,
    hint: 'Chưa hiện thực — adapter stub, để Phase 7.',
  },
  mock: {
    key: 'mock',
    label: 'Mock (không cần chain)',
    family: 'mock',
    implemented: true,
    requiresNode: false,
    hint: 'Ledger trong bộ nhớ. Dùng cho demo public / free-tier.',
  },
};

export const CHAIN_ORDER: ChainKey[] = ['mock', 'hardhat-local', 'evm', 'stellar'];

export function explorerTxUrl(key: ChainKey, txHash: string): string | null {
  const base = CHAINS[key].explorerBaseUrl;
  return base ? `${base}/tx/${txHash}` : null;
}

export function explorerAddressUrl(key: ChainKey, address: string): string | null {
  const base = CHAINS[key].explorerBaseUrl;
  return base ? `${base}/address/${address}` : null;
}
