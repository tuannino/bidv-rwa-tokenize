import 'server-only';

import { z } from 'zod';
import { DEFAULT_CHAIN, isChainKey, type ChainKey } from '@bidv/shared';

const boolFlag = (defaultValue: boolean) =>
  z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined || value.trim() === '') return defaultValue;
      return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
    });

const chainKeySchema = z
  .string()
  .optional()
  .transform((value): ChainKey => (isChainKey(value) ? value : DEFAULT_CHAIN));

const optionalUrl = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== '' ? value.trim() : undefined));

const positiveInteger = (defaultValue: number) =>
  z.coerce.number().int().positive().optional().default(defaultValue);

const privateKeySchema = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    if (!trimmed) return undefined;
    return /^[0-9a-fA-F]{64}$/.test(trimmed) ? `0x${trimmed}` : trimmed;
  })
  .refine((value) => value === undefined || /^0x[0-9a-fA-F]{64}$/.test(value), {
    message:
      'SERVER_SIGNER_PRIVATE_KEY phải là hex 32 byte (64 ký tự), có hoặc không có tiền tố 0x',
  });

export const KEEPER_SECRET_MIN_LENGTH = 32;

const keeperSecretSchema = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  })
  .refine((value) => value === undefined || value.length >= KEEPER_SECRET_MIN_LENGTH, {
    message: `KEEPER_SECRET phải dài ít nhất ${KEEPER_SECRET_MIN_LENGTH} ký tự (sinh bằng \`openssl rand -hex 16\`)`,
  });

const optionalText = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== '' ? value.trim() : undefined));

const pemText = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed.replace(/\\n/g, '\n') : undefined;
  });

const DEFAULT_FIREBLOCKS_CHAIN_ASSETS = 'evm:ETH_TEST5';

const envSchema = z.object({
  defaultChain: chainKeySchema,
  rpcHardhat: optionalUrl,
  rpcEvm: optionalUrl,
  rpcEvmLogs: optionalUrl,
  evmLogBlockChunk: positiveInteger(10_000),
  indexerConfirmations: z.coerce.number().int().nonnegative().optional().default(12),
  indexerSegmentBlocks: positiveInteger(50_000),
  indexerMaxBlocksPerSync: positiveInteger(200_000),
  indexerLeaseSeconds: positiveInteger(60),

  serverSignerPrivateKey: privateKeySchema,
  serverSignerPrivateKeyHardhatLocal: privateKeySchema,
  serverSignerPrivateKeyEvm: privateKeySchema,

  databaseUrl: optionalUrl,

  useMockKyc: boolFlag(true),
  useMockOracle: boolFlag(true),
  useMockCorebank: boolFlag(true),
  useMockDb: boolFlag(true),

  enableDemoPaymentMint: boolFlag(true),

  enableDemoTokenMint: boolFlag(false),
  enableDemoRecall: boolFlag(false),
  enableInvestorSell: boolFlag(false),

  fireblocksApiKey: optionalText,
  fireblocksSecretKey: pemText,
  fireblocksBaseUrl: z
    .string()
    .optional()
    .transform((value) => (value && value.trim() !== '' ? value.trim().replace(/\/+$/, '') : 'https://sandbox-api.fireblocks.io')),
  fireblocksVaultId: optionalText,
  fireblocksVaultAddress: optionalText,
  fireblocksChainAssets: z
    .string()
    .optional()
    .transform((value) => (value === undefined ? DEFAULT_FIREBLOCKS_CHAIN_ASSETS : value.trim())),
  fireblocksHashWaitMs: positiveInteger(30_000),

  enableSepoliaDemoProject: boolFlag(false),
  enableReadDiagnostics: boolFlag(false),

  keeperSecret: keeperSecretSchema,

  demoRole: z
    .string()
    .optional()
    .transform((value) => (value && value.trim() !== '' ? value.trim().toUpperCase() : 'TELLER')),

  demoActor: z
    .string()
    .optional()
    .transform((value) => (value && value.trim() !== '' ? value.trim() : undefined)),
});

export type ServerEnv = z.infer<typeof envSchema>;

function load(): ServerEnv {
  const parsed = envSchema.safeParse({
    defaultChain: process.env.NEXT_PUBLIC_DEFAULT_CHAIN,
    rpcHardhat: process.env.RPC_HARDHAT ?? process.env.NEXT_PUBLIC_RPC_HARDHAT,
    rpcEvm: process.env.RPC_EVM ?? process.env.NEXT_PUBLIC_RPC_EVM,
    rpcEvmLogs: process.env.RPC_EVM_LOGS,
    evmLogBlockChunk: process.env.EVM_LOG_BLOCK_CHUNK,
    indexerConfirmations: process.env.INDEXER_CONFIRMATIONS,
    indexerSegmentBlocks: process.env.INDEXER_SEGMENT_BLOCKS,
    indexerMaxBlocksPerSync: process.env.INDEXER_MAX_BLOCKS_PER_SYNC,
    indexerLeaseSeconds: process.env.INDEXER_LEASE_SECONDS,
    serverSignerPrivateKey: process.env.SERVER_SIGNER_PRIVATE_KEY,
    serverSignerPrivateKeyHardhatLocal: process.env.SERVER_SIGNER_PRIVATE_KEY_HARDHAT_LOCAL,
    serverSignerPrivateKeyEvm: process.env.SERVER_SIGNER_PRIVATE_KEY_EVM,
    databaseUrl: process.env.DATABASE_URL,
    useMockKyc: process.env.USE_MOCK_KYC,
    useMockOracle: process.env.USE_MOCK_ORACLE,
    useMockCorebank: process.env.USE_MOCK_COREBANK,
    useMockDb: process.env.USE_MOCK_DB,
    enableDemoPaymentMint: process.env.ENABLE_DEMO_PAYMENT_MINT,
    enableDemoTokenMint: process.env.ENABLE_DEMO_TOKEN_MINT,
    enableDemoRecall: process.env.ENABLE_DEMO_RECALL,
    enableInvestorSell: process.env.ENABLE_INVESTOR_SELL,
    fireblocksApiKey: process.env.FIREBLOCKS_API_KEY,
    fireblocksSecretKey: process.env.FIREBLOCKS_SECRET_KEY,
    fireblocksBaseUrl: process.env.FIREBLOCKS_BASE_URL,
    fireblocksVaultId: process.env.FIREBLOCKS_VAULT_ID,
    fireblocksVaultAddress: process.env.FIREBLOCKS_VAULT_ADDRESS,
    fireblocksChainAssets: process.env.FIREBLOCKS_CHAIN_ASSETS,
    fireblocksHashWaitMs: process.env.FIREBLOCKS_HASH_WAIT_MS,
    enableSepoliaDemoProject: process.env.ENABLE_SEPOLIA_DEMO_PROJECT,
    enableReadDiagnostics: process.env.ENABLE_READ_DIAGNOSTICS,
    keeperSecret: process.env.KEEPER_SECRET,
    demoRole: process.env.DEMO_ROLE ?? process.env.NEXT_PUBLIC_DEMO_ROLE,
    demoActor: process.env.DEMO_ACTOR,
  });

  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Cấu hình môi trường không hợp lệ:\n${detail}\nXem .env.example.`);
  }
  return parsed.data;
}

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= load();
  return cached;
}

export function resetServerEnvCache(): void {
  cached = undefined;
}

export function keeperSecretMatches(provided: string | null | undefined): boolean {
  const expected = serverEnv().keeperSecret;
  if (!expected || !provided) return false;
  if (provided.length !== expected.length) return false;

  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

export function signerPrivateKeyFor(chain: ChainKey): string | undefined {
  const env = serverEnv();
  switch (chain) {
    case 'hardhat-local':
      return env.serverSignerPrivateKeyHardhatLocal ?? env.serverSignerPrivateKey;
    case 'evm':
      return env.serverSignerPrivateKeyEvm ?? env.serverSignerPrivateKey;
    case 'stellar':
    case 'mock':
      return env.serverSignerPrivateKey;
  }
}
