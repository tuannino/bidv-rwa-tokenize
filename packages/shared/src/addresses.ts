import addressBookJson from './addresses.json';
import type { AddressBook, ChainKey, ContractName } from './types';

export const addressBook: AddressBook = (addressBookJson as { chains: AddressBook }).chains ?? {};

function screamingSnake(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toUpperCase();
}

function envKey(chain: ChainKey, contract: ContractName): string {
  return `NEXT_PUBLIC_ADDR_${screamingSnake(chain.replace(/-/g, '_'))}_${screamingSnake(contract)}`;
}

function readEnv(key: string): string | undefined {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const value = env?.[key];
  return value && value.length > 0 ? value : undefined;
}

export function findContractAddress(
  chain: ChainKey,
  contract: ContractName,
): string | undefined {
  return readEnv(envKey(chain, contract)) ?? addressBook[chain]?.contracts?.[contract];
}

const HARDHAT_NETWORK: Partial<Record<ChainKey, string>> = {
  'hardhat-local': 'localhost',
  evm: 'sepolia',
};

export function getContractAddress(chain: ChainKey, contract: ContractName): string {
  const address = findContractAddress(chain, contract);
  if (!address) {
    const network = HARDHAT_NETWORK[chain];
    const deployHint = network
      ? `(a) deploy rồi nạp lại địa chỉ ` +
        `(cd packages/contracts-evm && npx hardhat run scripts/deploy.js --network ${network})`
      : `(a) deploy contract cho chain này`;

    throw new Error(
      `Chưa có địa chỉ ${contract} cho chain "${chain}". ` +
        `Cách sửa: ${deployHint}, hoặc (b) đặt biến môi trường ${envKey(chain, contract)}.`,
    );
  }
  return address;
}

export { envKey as addressEnvKey };
