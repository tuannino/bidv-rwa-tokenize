import { defineConfig, devices } from '@playwright/test';

const CHAIN = process.env.E2E_CHAIN ?? 'mock';
const ON_HARDHAT = CHAIN === 'hardhat-local';
const USE_DEV = process.env.E2E_DEV === '1';

const HARDHAT_DIST_DIR = '.next-hardhat';

const PORT = Number(process.env.E2E_PORT ?? (ON_HARDHAT ? 3200 : 3100));

const HOST = process.env.E2E_HOST ?? 'localhost';
const BASE_URL = process.env.E2E_BASE_URL ?? `http://${HOST}:${PORT}`;

const NO_PROXY_HOSTS = ['localhost', '127.0.0.1', HOST].join(',');
process.env.NO_PROXY = process.env.NO_PROXY
  ? `${process.env.NO_PROXY},${NO_PROXY_HOSTS}`
  : NO_PROXY_HOSTS;
process.env.no_proxy = process.env.NO_PROXY;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [
    ON_HARDHAT
      ? {
          name: 'hardhat',
          testMatch: [
            'mint.spec.ts',
            'wallet-connect.spec.ts',
            'chain-scope.spec.ts',
            'permit-order.spec.ts',
            'vault-withdraw.spec.ts',
            'zz-distribution-approval.spec.ts',
          ],
          use: { ...devices['Desktop Chrome'] },
        }
      : { name: 'mock', use: { ...devices['Desktop Chrome'] } },
  ],

  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: USE_DEV ? `npx next dev --port ${PORT}` : `npx next start --port ${PORT}`,
        url: BASE_URL,
        timeout: 120_000,
        reuseExistingServer: !process.env.CI && !ON_HARDHAT,
        env: {
          ...(ON_HARDHAT && { NEXT_DIST_DIR: HARDHAT_DIST_DIR }),
          NEXT_PUBLIC_DEFAULT_CHAIN: CHAIN,
          USE_MOCK_KYC: 'true',
          USE_MOCK_DB: 'true',
          DEMO_ROLE: 'TELLER',
          ENABLE_DEMO_TOKEN_MINT: 'true',
          ENABLE_DEMO_PAYMENT_MINT: 'true',
          ENABLE_INVESTOR_SELL: 'true',
          SERVER_SIGNER_PRIVATE_KEY:
            '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
          RPC_HARDHAT: `http://127.0.0.1:${process.env.EVM_LOCAL_PORT ?? 8545}`,
        },
      },
});
