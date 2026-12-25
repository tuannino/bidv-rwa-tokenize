import 'server-only';

import { getCloudflareContext } from '@opennextjs/cloudflare';
import { Client, type ClientBase } from 'pg';
import { readStep } from '@/lib/diagnostics/read-trace';
import { serverEnv } from '@/lib/config/env';
import { configuredProjectSeeds } from './configured-seed-data';
import { INIT_SQL } from './init-sql.generated';
import { SEED_ACTOR_ROLE, SEED_CONFIG_ROWS, SEED_ROLE_ROWS } from './seed-data';

type HyperdriveBinding = { connectionString?: unknown };

type ConnectionTarget = {
  databaseUrl: string;
  requestKey?: object;
};

type RequestClientState = {
  databaseUrl: string;
  client: Client;
  connected: Promise<Client>;
  initialization?: Promise<void>;
};

const initializedConnections = new Set<string>();

const requestClients = new WeakMap<object, RequestClientState>();

const CONNECT_TIMEOUT_MS = 12_000;
const QUERY_TIMEOUT_MS = 30_000;

function connectionTarget(): ConnectionTarget {
  try {
    const context = getCloudflareContext();
    const binding = (context.env as CloudflareEnv & { HYPERDRIVE?: HyperdriveBinding }).HYPERDRIVE;
    if (typeof binding?.connectionString === 'string' && binding.connectionString.length > 0) {
      return { databaseUrl: binding.connectionString, requestKey: context.ctx };
    }
  } catch {
  }

  const fallback = serverEnv().databaseUrl;
  if (fallback) return { databaseUrl: fallback };
  throw new Error(
    'USE_MOCK_DB=false nhưng không có binding HYPERDRIVE và thiếu DATABASE_URL. ' +
      'Cách sửa: cấu hình Hyperdrive cho Worker, đặt DATABASE_URL khi chạy Node/Docker, ' +
      'hoặc để USE_MOCK_DB=true để lưu trong bộ nhớ.',
  );
}

function createClient(databaseUrl: string): Client {
  return new Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
  });
}

async function withClient<T>(
  databaseUrl: string,
  body: (client: Client) => Promise<T>,
): Promise<T> {
  const client = createClient(databaseUrl);
  let connected = false;
  try {
    await readStep('db.connect', () => client.connect());
    connected = true;
    return await body(client);
  } finally {
    if (connected) await readStep('db.close', () => client.end());
  }
}

function isConnectionFailure(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return typeof code === 'string' && (
    code.startsWith('ECONN') ||
    code === 'EPIPE' ||
    code === 'ETIMEDOUT' ||
    code.startsWith('08') ||
    code === '57P01' ||
    code === '57P02' ||
    code === '57P03'
  );
}

function invalidateRequestClient(requestKey: object, state: RequestClientState): void {
  if (requestClients.get(requestKey) === state) requestClients.delete(requestKey);
}

function requestClient(target: ConnectionTarget & { requestKey: object }): RequestClientState {
  const existing = requestClients.get(target.requestKey);
  if (existing?.databaseUrl === target.databaseUrl) return existing;

  const client = createClient(target.databaseUrl);
  const state: RequestClientState = {
    databaseUrl: target.databaseUrl,
    client,
    connected: Promise.resolve(client),
  };
  requestClients.set(target.requestKey, state);
  client.on('error', () => invalidateRequestClient(target.requestKey, state));
  state.connected = readStep('db.connect', () => client.connect())
    .then(() => client)
    .catch((error) => {
      invalidateRequestClient(target.requestKey, state);
      throw error;
    });
  return state;
}

async function queryClient<T extends object>(
  target: ConnectionTarget,
  sql: string,
  params: unknown[],
): Promise<T[]> {
  if (!target.requestKey) {
    return withClient(target.databaseUrl, async (client) => {
      const result = await readStep('db.query', () => client.query<T>(sql, params));
      return result.rows;
    });
  }

  const state = requestClient(target as ConnectionTarget & { requestKey: object });
  const client = await state.connected;
  try {
    const result = await readStep('db.query', () => client.query<T>(sql, params));
    return result.rows;
  } catch (error) {
    if (isConnectionFailure(error)) invalidateRequestClient(target.requestKey, state);
    throw error;
  }
}

const TIMESTAMP_COLUMNS: ReadonlyArray<[table: string, column: string]> = [
  ['Txn', 'createdAt'],
  ['AuditLog', 'createdAt'],
  ['Investor', 'createdAt'],
  ['Investor', 'updatedAt'],
  ['Investor', 'kycDecidedAt'],
];

function namesFromInitSql(pattern: RegExp): string[] {
  return [...INIT_SQL.matchAll(pattern)].map((match) => match[1]!);
}

const EXPECTED_TABLES = namesFromInitSql(/CREATE TABLE "([^"]+)"/g);
const EXPECTED_TYPES = namesFromInitSql(/CREATE TYPE "([^"]+)"/g);
const EXPECTED_INDEXES = namesFromInitSql(/CREATE (?:UNIQUE )?INDEX "([^"]+)"/g);
const EXPECTED_CONSTRAINTS = namesFromInitSql(/CONSTRAINT "([^"]+)"/g);

function addedColumnNames(): string[] {
  return ADDED_COLUMNS.map((statement) => {
    const match = /"([^"]+)" ADD COLUMN IF NOT EXISTS "([^"]+)"/.exec(statement);
    if (!match) {
      throw new Error(`ADDED_COLUMNS có câu không theo khuôn ALTER ... ADD COLUMN IF NOT EXISTS: ${statement}`);
    }
    return `${match[1]}.${match[2]}`;
  });
}

async function schemaObjectsReady(client: ClientBase): Promise<boolean> {
  const timestampColumns = TIMESTAMP_COLUMNS.map(([table, column]) => `${table}.${column}`);
  const addedColumns = addedColumnNames();
  const { rows } = await client.query<{ ready: boolean }>(
    `SELECT
       (SELECT count(*) FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
           AND c.relname = ANY($1::text[])) = $2
       AND
       (SELECT count(*) FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
         WHERE n.nspname = 'public' AND t.typname = ANY($3::text[])) = $4
       AND
       (SELECT count(*) FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relkind = 'i'
           AND c.relname = ANY($5::text[])) = $6
       AND
       (SELECT count(*) FROM pg_constraint c
          JOIN pg_namespace n ON n.oid = c.connamespace
         WHERE n.nspname = 'public' AND c.conname = ANY($7::text[])) = $8
       AND NOT EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name || '.' || column_name = ANY($9::text[])
            AND data_type = 'timestamp without time zone'
       )
       AND
       (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name || '.' || column_name = ANY($10::text[])) = $11
       AS ready`,
    [
      EXPECTED_TABLES,
      EXPECTED_TABLES.length,
      EXPECTED_TYPES,
      EXPECTED_TYPES.length,
      EXPECTED_INDEXES,
      EXPECTED_INDEXES.length,
      EXPECTED_CONSTRAINTS,
      EXPECTED_CONSTRAINTS.length,
      timestampColumns,
      addedColumns,
      addedColumns.length,
    ],
  );
  return rows[0]?.ready === true;
}

async function seedDataReady(client: ClientBase): Promise<boolean> {
  const projects = configuredProjectSeeds().map((project) => ({
    tokenSymbol: project.tokenSymbol,
    chain: project.chain,
    contractAddress: project.contractAddress ?? null,
  }));
  const { rows } = await client.query<{ ready: boolean }>(
    `WITH expected_projects AS (
       SELECT * FROM jsonb_to_recordset($5::jsonb)
         AS seed("tokenSymbol" text, "chain" text, "contractAddress" text)
     )
     SELECT
       (SELECT count(*) FROM "SystemConfig" WHERE "key" = ANY($1::text[])) = $2
       AND
       (SELECT count(*) FROM "Role" WHERE "name" = ANY($3::text[])) = $4
       AND
       (SELECT count(*) FROM expected_projects seed
          JOIN "Project" project
            ON project."tokenSymbol" = seed."tokenSymbol"
           AND project."chain"::text = seed."chain"
         WHERE project."issuedAt" IS NOT NULL
            OR project."contractAddress" IS NOT DISTINCT FROM seed."contractAddress") = $6
       AS ready`,
    [
      SEED_CONFIG_ROWS.map((row) => row.key),
      SEED_CONFIG_ROWS.length,
      SEED_ROLE_ROWS.map((row) => row.name),
      SEED_ROLE_ROWS.length,
      JSON.stringify(projects),
      projects.length,
    ],
  );
  return rows[0]?.ready === true;
}

async function migrateTimestampColumns(client: ClientBase): Promise<void> {
  for (const [table, column] of TIMESTAMP_COLUMNS) {
    const { rows } = await client.query<{ data_type: string }>(
      `SELECT data_type FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
      [table, column],
    );
    if (rows[0]?.data_type !== 'timestamp without time zone') continue;

    await client.query(
      `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE timestamptz(3)
         USING "${column}" AT TIME ZONE 'UTC'`,
    );
  }
}

const ADDED_COLUMNS: readonly string[] = [
  `ALTER TABLE IF EXISTS "PurchaseOrder" ADD COLUMN IF NOT EXISTS "clientRequestId" TEXT NOT NULL DEFAULT gen_random_uuid()::text`,
  `ALTER TABLE IF EXISTS "PurchaseOrder" ADD COLUMN IF NOT EXISTS "side" TEXT NOT NULL DEFAULT 'BUY'`,
  `ALTER TABLE IF EXISTS "PurchaseOrder" ADD COLUMN IF NOT EXISTS "checkingAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "PurchaseOrder" ADD COLUMN IF NOT EXISTS "reconciledAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "PurchaseOrder" ADD COLUMN IF NOT EXISTS "settlingAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "PurchaseOrder" ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "distributorAddress" TEXT`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "distributionId" INTEGER`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "openTxHash" TEXT`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "vaultPeriodRef" INTEGER`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "vaultCloseStatus" TEXT`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "vaultCloseTxHash" TEXT`,
  `ALTER TABLE IF EXISTS "PurchaseOrder" ADD COLUMN IF NOT EXISTS "permit" JSONB`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "approvalStatus" TEXT`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "expectedAmount" DECIMAL(78,0)`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "approvedAmount" DECIMAL(78,0)`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "approvedBy" TEXT`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "reapprovedFrom" DECIMAL(78,0)`,
  `ALTER TABLE IF EXISTS "DistributionPeriod" ADD COLUMN IF NOT EXISTS "activeChain" TEXT`,
  `ALTER TABLE IF EXISTS "KeeperRun" ADD COLUMN IF NOT EXISTS "triggerSource" TEXT NOT NULL DEFAULT 'KEEPER'`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "projectId" TEXT`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "maturityDate" TEXT`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "recallFrom" TEXT`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "noticeDays" INTEGER`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "openedBy" TEXT`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "reason" TEXT`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "freezeRequestedAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "freezeTxHash" TEXT`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "frozenAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "unfreezeRequestedAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "unfreezeTxHash" TEXT`,
  `ALTER TABLE IF EXISTS "SettlementRound" ADD COLUMN IF NOT EXISTS "activeChain" TEXT`,
  `ALTER TABLE IF EXISTS "SettlementCase" ADD COLUMN IF NOT EXISTS "burnSentAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "SettlementCase" ADD COLUMN IF NOT EXISTS "failedAt" TIMESTAMPTZ(3)`,
  `ALTER TABLE IF EXISTS "SettlementCase" ADD COLUMN IF NOT EXISTS "reason" TEXT`,
  `ALTER TABLE IF EXISTS "WithdrawRequest" ADD COLUMN IF NOT EXISTS "payoutTxHash" TEXT`,
  `ALTER TABLE IF EXISTS "TokenRequest" ADD COLUMN IF NOT EXISTS "custody" TEXT NOT NULL DEFAULT 'SERVER'`,
  `ALTER TABLE IF EXISTS "TokenRequest" ADD COLUMN IF NOT EXISTS "custodyTxId" TEXT`,
  `ALTER TABLE IF EXISTS "TokenRequest" ADD COLUMN IF NOT EXISTS "custodyContext" TEXT`,
];

const BACKFILL_STATEMENTS: readonly string[] = [
  `UPDATE "DistributionPeriod" p SET "activeChain" = p."chain"
     FROM (SELECT DISTINCT ON ("chain") "id" FROM "DistributionPeriod"
            WHERE "status" IN ('OPENING','OPEN','DISTRIBUTING')
            ORDER BY "chain", "openedAt", "id") oldest
    WHERE p."id" = oldest."id" AND p."activeChain" IS NULL
      AND NOT EXISTS (SELECT 1 FROM "DistributionPeriod" q WHERE q."activeChain" = p."chain")`,
];

async function backfillColumns(client: ClientBase): Promise<void> {
  for (const statement of BACKFILL_STATEMENTS) await client.query(statement);
}

async function addMissingColumns(client: ClientBase): Promise<void> {
  for (const statement of ADDED_COLUMNS) await client.query(statement);
}

const ALREADY_EXISTS_CODES: ReadonlySet<string> = new Set([
  '42P07',
  '42P06',
  '42710',
  '42701',
]);

function splitStatements(sql: string): string[] {
  if (sql.includes('$$')) {
    throw new Error(
      'prisma/init.sql có khối $$…$$ nên không cắt theo dấu ; được nữa. ' +
        'Xem lại splitStatements() trong store/postgres.pool.ts.',
    );
  }
  return sql
    .split(';')
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0 && !/^(--[^\n]*\n?)*$/.test(chunk));
}

async function applyInitSql(client: ClientBase, sql: string): Promise<void> {
  for (const statement of splitStatements(sql)) {
    await client.query('SAVEPOINT bidv_ddl');
    try {
      await client.query(statement);
      await client.query('RELEASE SAVEPOINT bidv_ddl');
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (!code || !ALREADY_EXISTS_CODES.has(code)) throw error;
      await client.query('ROLLBACK TO SAVEPOINT bidv_ddl');
      await client.query('RELEASE SAVEPOINT bidv_ddl');
    }
  }
}

export async function seedInitialData(client: ClientBase): Promise<void> {
  for (const row of SEED_CONFIG_ROWS) {
    await client.query(
      `INSERT INTO "SystemConfig" ("key","value","type","updatedBy","updatedAt")
       VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP)
       ON CONFLICT ("key") DO NOTHING`,
      [row.key, row.value, row.type, SEED_ACTOR_ROLE],
    );
  }

  for (const project of configuredProjectSeeds()) {
    await client.query(
      `INSERT INTO "Project"
       ("id","tokenSymbol","name","totalSupply","status","chain","contractAddress","updatedAt")
       VALUES (gen_random_uuid()::text,$1,$2,$3,$4,$5,$6,CURRENT_TIMESTAMP)
       ON CONFLICT ("tokenSymbol","chain") DO UPDATE
       SET "contractAddress" = EXCLUDED."contractAddress",
           "updatedAt" = CURRENT_TIMESTAMP
       WHERE "Project"."issuedAt" IS NULL
         AND "Project"."contractAddress" IS DISTINCT FROM EXCLUDED."contractAddress"`,
      [
        project.tokenSymbol,
        project.name,
        project.totalSupply,
        project.status,
        project.chain,
        project.contractAddress ?? null,
      ],
    );
  }

  for (const role of SEED_ROLE_ROWS) {
    await client.query(
      `INSERT INTO "Role" ("id","name","isConfig")
       VALUES (gen_random_uuid()::text,$1,$2)
       ON CONFLICT ("name") DO NOTHING`,
      [role.name, role.isConfig],
    );
  }
}

async function ensureSchema(client: ClientBase): Promise<void> {
  try {
    await client.query('BEGIN');
    if (!(await readStep('db.schema.catalog', () => schemaObjectsReady(client)))) {
      await readStep('db.schema.lock', () => client.query('SELECT pg_advisory_xact_lock(918273645)'));
      if (!(await readStep('db.schema.catalog', () => schemaObjectsReady(client)))) {
        await readStep('db.schema.columns', () => addMissingColumns(client));
        await readStep('db.schema.ddl', () => applyInitSql(client, INIT_SQL));
        await readStep('db.schema.timestamps', () => migrateTimestampColumns(client));
        await readStep('db.schema.backfill', () => backfillColumns(client));
      }
    }
    await readStep('db.schema.seed', () => seedInitialData(client));
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function ensureSchemaFromRequestClient(
  databaseUrl: string,
  client: ClientBase,
): Promise<void> {
  const schemaReady = await readStep('db.schema.catalog', () => schemaObjectsReady(client));
  if (schemaReady && await readStep('db.schema.seed-check', () => seedDataReady(client))) return;
  await withClient(databaseUrl, ensureSchema);
}

async function ensureSchemaReady(target: ConnectionTarget): Promise<void> {
  if (initializedConnections.has(target.databaseUrl)) return;

  if (!target.requestKey) {
    await readStep('db.schema.verify', () => withClient(target.databaseUrl, ensureSchema));
    initializedConnections.add(target.databaseUrl);
    return;
  }

  const state = requestClient(target as ConnectionTarget & { requestKey: object });
  state.initialization ??= readStep('db.schema.verify', async () => {
    const client = await state.connected;
    await ensureSchemaFromRequestClient(target.databaseUrl, client);
  })
    .then(() => {
      initializedConnections.add(target.databaseUrl);
    })
    .catch((error) => {
      state.initialization = undefined;
      if (isConnectionFailure(error)) invalidateRequestClient(target.requestKey!, state);
      throw error;
    });
  await state.initialization;
}

export type PgQuery = <T extends object>(sql: string, params?: unknown[]) => Promise<T[]>;

export const pgQuery: PgQuery = async <T extends object>(sql: string, params: unknown[] = []) => {
  const target = connectionTarget();
  await readStep('db.schema.wait', () => ensureSchemaReady(target));
  return queryClient<T>(target, sql, params);
};

export type PgTransaction = <T>(
  body: (run: <R extends object>(sql: string, params?: unknown[]) => Promise<R[]>) => Promise<T>,
) => Promise<T>;

export const pgTransaction: PgTransaction = async <T>(
  body: (run: <R extends object>(sql: string, params?: unknown[]) => Promise<R[]>) => Promise<T>,
): Promise<T> => {
  const target = connectionTarget();
  await readStep('db.schema.wait', () => ensureSchemaReady(target));
  return withClient(target.databaseUrl, async (client) => {
    try {
      await client.query('BEGIN');
      const result = await body(async <R extends object>(sql: string, params: unknown[] = []) => {
        const rows = await client.query<R>(sql, params);
        return rows.rows;
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
};
