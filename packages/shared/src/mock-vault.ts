import { findContractAddress } from './addresses';
import { CHAINS } from './chains';
import type { ChainKey } from './types';

export const MOCK_VAULT_ADDRESS = '0xE1237075C0AB261E3FE96E55Bc8fF5eB2aba1Cc2';

export function vaultAddressFor(chain: ChainKey): string | undefined {
  return CHAINS[chain].family === 'mock' ? MOCK_VAULT_ADDRESS : findContractAddress(chain, 'SpvPaymentVault');
}

export const MOCK_PROFIT_DISTRIBUTOR_ADDRESS = '0x67C48fdA18F68acf2eD6d8A80436930Ff226948e';

export function profitDistributorAddressFor(chain: ChainKey): string | undefined {
  return CHAINS[chain].family === 'mock'
    ? MOCK_PROFIT_DISTRIBUTOR_ADDRESS
    : findContractAddress(chain, 'ProfitDistributor');
}
