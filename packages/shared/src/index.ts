import sampleWalletsJson from './sample-wallets.json';

export * from './types';
export * from './chains';
export * from './abi/index';
export { buildPermitTypedData } from './permit.js';
export type { PermitAddress, PermitTypedData, PermitTypedDataInput } from './permit.js';
export { orderIdFromOrderRef, orderRefFromOrderId } from './order-ref';
export {
  addressBook,
  addressEnvKey,
  findContractAddress,
  getContractAddress,
} from './addresses';
export {
  MOCK_PROFIT_DISTRIBUTOR_ADDRESS,
  MOCK_VAULT_ADDRESS,
  profitDistributorAddressFor,
  vaultAddressFor,
} from './mock-vault';

export const SAMPLE_WALLETS: Readonly<Record<'NDT001' | 'NB001', string>> = sampleWalletsJson.wallets;

export const PUBLIC_SAMPLE_WALLETS: readonly string[] = [
  ...Object.values(sampleWalletsJson.wallets),
  sampleWalletsJson.hardhatAccount0,
];

export { default as tokenParameters } from './token-parameters.json';
