export const CHAIN_KEYS = ['hardhat-local', 'evm', 'stellar', 'mock'] as const;
export type ChainKey = (typeof CHAIN_KEYS)[number];

export function isChainKey(value: unknown): value is ChainKey {
  return typeof value === 'string' && (CHAIN_KEYS as readonly string[]).includes(value);
}

export type ChainFamily = 'evm' | 'stellar' | 'mock';

export type TxStatus = 'PENDING' | 'CONFIRMED' | 'FAILED';

export interface TxResult {
  txHash: string;
  status: TxStatus;
  reason?: string;
}

export const CONTRACT_NAMES = [
  'ProjectToken',
  'VNDToken',
  'ProfitDistributor',
  'Redemption',
  'IdentityRegistry',
  'ModularCompliance',
  'AllowAllModule',
  'SpvPaymentVault',
  'OrderSettlement',
] as const;
export type ContractName = (typeof CONTRACT_NAMES)[number];

export type ContractAddressMap = Partial<Record<ContractName, string>>;

export interface DeploymentRecord {
  chainId?: number;
  deployer?: string;
  deployedAt?: string;
  deployBlock?: number;
  contracts: ContractAddressMap;
}

export type AddressBook = Partial<Record<ChainKey, DeploymentRecord>>;

export const VIETNAM_COUNTRY_CODE = 704;
