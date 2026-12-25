import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONFIG_KEYS,
  DISTRIBUTION_MIN_NEW_BALANCE,
  DISTRIBUTION_STUCK_AFTER_RUNS,
  WPT_ISSUE_PRICE_VND,
} from '@/lib/config/issue-terms';
import type { ILedgerPort, TxResult } from '@/lib/ledger/ledger.port';

const fault = vi.hoisted(() => ({
  batchCalls: 0,
  batchWallets: [] as string[][],
  failBatch: null as null | number,
  onPoolBalance: null as null | (() => Promise<void>),
}));

vi.mock('@/lib/ledger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/ledger')>();
  return {
    ...actual,
    getLedger: (...args: Parameters<typeof actual.getLedger>): ILedgerPort => {
      const real = actual.getLedger(...args);
      return {
        ...real,
        async profitPoolBalance(): Promise<bigint> {
          if (fault.onPoolBalance) await fault.onPoolBalance();
          return real.profitPoolBalance();
        },
        async distributeBatch(snapshotId: number, wallets: readonly string[]): Promise<TxResult> {
          fault.batchCalls += 1;
          fault.batchWallets.push([...wallets]);

          if (fault.failBatch === fault.batchCalls) {
            throw new actual.LedgerError(
              real.chain,
              'distributeBatch',
              'Mất kết nối RPC khi gửi lô chia lợi nhuận.',
            );
          }
          return real.distributeBatch(snapshotId, wallets);
        },
      };
    },
  };
});

const { KEEPER_SECRET_MIN_LENGTH, resetServerEnvCache } = await import('@/lib/config/env');
const { resetMockLedger, seedMockLedger } = await import('@/lib/ledger/mock.adapter');
const { getLedger } = await import('@/lib/ledger');
const {
  getConfigStore,
  getDistributionStore,
  getKeeperStore,
  getOrderStore,
  getStore,
  resetMemoryStore,
  resetStoreCache,
} = await import('@/lib/store');
const { DISTRIBUTION_JOB_NAME, listDistributionRuns, runDistributionCycle } = await import(
  '@/lib/bank/distribution-trigger.service'
);
const { approveDistribution } = await import('@/lib/bank/distribution-approval.service');
const { POST: keeperRoute } = await import('@/app/api/keeper/distribution/route');

const CHAIN = 'mock';

const PRICE = BigInt(WPT_ISSUE_PRICE_VND);

function actAs(role: string) {
  process.env.DEMO_ROLE = role;
  resetServerEnvCache();
}

async function seedHolder(wallet: string, wpt: bigint) {
  const ledger = getLedger(CHAIN);
  await ledger.whitelist(wallet);
  await ledger.mint(wallet, wpt);
  await getOrderStore().createOrder({
    chain: CHAIN,
    investorWallet: wallet,
    wptAmount: wpt.toString(),
    vndAmount: (wpt * PRICE).toString(),
    actorRole: 'INVESTOR',
    status: 'COMPLETED',
  });
}

function setProfitPool(amount: bigint) {
  seedMockLedger({ profitPool: amount });
}

function holderWallets(count: number): string[] {
  return Array.from(
    { length: count },
    (_, index) => `0x${'c'.repeat(36)}${index.toString(16).padStart(4, '0')}`,
  );
}

async function setConfigValue(key: string, value: string, type: 'bigint' | 'number' | 'string') {
  await getConfigStore().setConfig({ key, value, type, changedBy: 'TELLER' });
}

async function readMark(): Promise<string> {
  const row = await getConfigStore().getConfig(CONFIG_KEYS.distributionLastSettledBalance);
  return row?.value ?? 'chưa có dòng nào';
}

async function cycleOk() {
  const result = await runDistributionCycle({ chain: CHAIN });
  expect(result.ok, result.ok ? '' : result.error).toBe(true);
  if (!result.ok) throw new Error('vòng chạy bị từ chối');
  return result.data;
}

async function listRuns() {
  return getKeeperStore().listRuns({ jobName: DISTRIBUTION_JOB_NAME, limit: 100 });
}

async function approveOk() {
  const amount = await getLedger(CHAIN).unallocatedProfit();
  actAs('CONTROLLER');
  try {
    const result = await approveDistribution({ chain: CHAIN, expectedAmount: amount.toString() });
    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    if (!result.ok) throw new Error('không duyệt được');
    return result.data;
  } finally {
    actAs('TELLER');
  }
}

async function listPeriods() {
  return getDistributionStore().listPeriods({ limit: 100 });
}

async function distributionAudit() {
  const rows = await getStore().listAudit({ limit: 500 });
  return rows.filter((row) => row.action === 'distribution:execute');
}

async function paymentBalances(wallets: readonly string[]): Promise<bigint[]> {
  const ledger = getLedger(CHAIN);
  const out: bigint[] = [];
  for (const wallet of wallets) out.push(await ledger.paymentBalanceOf(wallet));
  return out;
}

function barrier(count: number): () => Promise<void> {
  let seen = 0;
  let open!: () => void;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });

  return async () => {
    seen += 1;
    if (seen >= count) open();
    await opened;
  };
}

const SECRET = 'a'.repeat(KEEPER_SECRET_MIN_LENGTH);

async function callKeeper(token: string | null, body: unknown = { chain: CHAIN }) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token !== null) headers.authorization = `Bearer ${token}`;

  return keeperRoute(
    new Request('https://bank.example/api/keeper/distribution', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  fault.batchCalls = 0;
  fault.batchWallets = [];
  fault.failBatch = null;
  fault.onPoolBalance = null;
  resetMockLedger();
  resetMemoryStore();
  resetStoreCache();
  process.env.USE_MOCK_DB = 'true';
  actAs('TELLER');
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.DEMO_ROLE;
  delete process.env.USE_MOCK_DB;
  delete process.env.KEEPER_SECRET;
  delete process.env.NEXT_PUBLIC_DEFAULT_CHAIN;
  resetServerEnvCache();
  resetStoreCache();
});

describe('ca 1 — số dư không tăng thì không mở kỳ, không chia', () => {
  it('ghi một vòng chạy không có việc và không chạm chuỗi để ghi', async () => {
    await seedHolder(holderWallets(1)[0], 10n);
    await setConfigValue(CONFIG_KEYS.distributionLastSettledBalance, '7', 'bigint');
    setProfitPool(0n);

    const view = await cycleOk();

    expect(view.outcome).toBe('NO_NEW_FUNDS');
    expect(view.periodId).toBeNull();
    expect(view.batches).toBe(0);
    expect(await listPeriods()).toHaveLength(0);
    expect(fault.batchCalls).toBe(0);

    const runs = await listRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'SUCCESS', error: null });
    expect(runs[0].finishedAt).not.toBeNull();
  });

  it('mốc số dư không đổi', async () => {
    await setConfigValue(CONFIG_KEYS.distributionLastSettledBalance, '7', 'bigint');
    setProfitPool(7n);

    await cycleOk();

    expect(await readMark()).toBe('7');
  });
});

describe('ca 2: số dư tăng thì keeper chờ duyệt, Kiểm soát viên duyệt thì mở kỳ và chia', () => {
  async function seedThreeHolders() {
    const [a, b, c] = holderWallets(3);
    await seedHolder(a, 1n);
    await seedHolder(b, 2n);
    await seedHolder(c, 3n);
    setProfitPool(1_000_001n);
    return [a, b, c] as const;
  }

  it('FE-08 QĐ-E: keeper thấy tiền mới thì AWAITING_APPROVAL, không mở kỳ, không gửi gì', async () => {
    await seedThreeHolders();

    const view = await cycleOk();

    expect(view.outcome).toBe('AWAITING_APPROVAL');
    expect(view.periodId).toBeNull();
    expect(await listPeriods()).toHaveLength(0);
    expect(fault.batchCalls).toBe(0);
  });

  it('lần duyệt mở đúng MỘT kỳ với mã theo ngày UTC và số thứ tự', async () => {
    await seedThreeHolders();

    const approved = await approveOk();

    expect(approved.outcome).toBe('DISTRIBUTED');
    expect(approved.runNo).toBe(1);

    const periods = await listPeriods();
    expect(periods).toHaveLength(1);
    expect(periods[0].periodKey).toMatch(/^mock:\d{4}-\d{2}-\d{2}-\d{2}$/);
    expect(periods[0].periodKey).toBe(approved.period.periodKey);
    expect(periods[0]).toMatchObject({ status: 'COMPLETED', totalAmount: '1000001', approvalStatus: 'APPROVED' });
  });

  it('tiền tới đúng ví theo tỷ lệ nắm giữ, đối chiếu số dư THẬT trên chuỗi', async () => {
    const [a, b, c] = await seedThreeHolders();

    await approveOk();

    expect(await paymentBalances([a, b, c])).toEqual([166_666n, 333_333n, 500_000n]);
  });

  it('cập nhật mốc số dư bằng phần dư còn lại trong ví, không phải bằng tổng đã nhận', async () => {
    await seedThreeHolders();

    await approveOk();

    expect(await readMark()).toBe('2');
    expect(await getLedger(CHAIN).profitPoolBalance()).toBe(2n);
  });

  it('vòng keeper kế tiếp thấy phần dư KHÔNG phải tiền mới nên không đề nghị kỳ thứ hai', async () => {
    await seedThreeHolders();
    await approveOk();

    const second = await cycleOk();

    expect(second.outcome).toBe('NO_NEW_FUNDS');
    expect(await listPeriods()).toHaveLength(1);
  });

  it('lần nạp tiếp theo: keeper chờ duyệt, lần duyệt mở kỳ MỚI với số thứ tự tăng', async () => {
    await seedThreeHolders();
    const first = await approveOk();

    setProfitPool(600_002n);
    expect((await cycleOk()).outcome).toBe('AWAITING_APPROVAL');
    const second = await approveOk();

    expect(second.outcome).toBe('DISTRIBUTED');
    expect(second.period.periodKey).not.toBe(first.period.periodKey);
    expect(second.period.periodKey.endsWith('-02')).toBe(true);
    expect(await listPeriods()).toHaveLength(2);
  });
});

describe('ca 3 và 4 — nhiều ví hơn số lô cho phép mỗi vòng', () => {
  async function seedSixHolders() {
    const wallets = holderWallets(6);
    for (const wallet of wallets) await seedHolder(wallet, 1n);
    setProfitPool(6_001n);
    return wallets;
  }

  async function limitToFourWalletsPerRun() {
    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '2', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '2', 'number');
  }

  it('lượt đầu (lần duyệt) chia dở và mốc số dư KHÔNG đổi', async () => {
    await seedSixHolders();
    await limitToFourWalletsPerRun();

    const first = await approveOk();

    expect(first.outcome).toBe('PARTIAL');
    expect(first.run?.batches).toBe(2);
    expect(first.run?.paid).toBe(4);
    expect(first.run?.outstanding).toBe(2);
    expect(await readMark()).toBe('chưa có dòng nào');
  });

  it('vòng keeper chia tiếp ĐÚNG kỳ đang dở, không mở kỳ mới', async () => {
    await seedSixHolders();
    await limitToFourWalletsPerRun();
    const first = await approveOk();

    const second = await cycleOk();

    expect(second.outcome).toBe('DISTRIBUTED');
    expect(second.periodId).toBe(first.period.id);
    expect(second.runNo).toBe(2);
    expect(await listPeriods()).toHaveLength(1);
  });

  it('chia xong TOÀN BỘ mới cập nhật mốc số dư', async () => {
    const wallets = await seedSixHolders();
    await limitToFourWalletsPerRun();

    await approveOk();
    expect(await readMark()).toBe('chưa có dòng nào');

    const second = await cycleOk();

    expect(second.outstanding).toBe(0);
    expect(await readMark()).toBe('1');
    expect(await paymentBalances(wallets)).toEqual([1_000n, 1_000n, 1_000n, 1_000n, 1_000n, 1_000n]);
  });

  it('hai vòng của cùng một kỳ là hai dòng mốc chạy khác nhau, ghi đúng nguồn kích hoạt', async () => {
    await seedSixHolders();
    await limitToFourWalletsPerRun();
    await approveOk();
    await cycleOk();

    const runs = await listRuns();
    expect(runs).toHaveLength(2);
    const byNo = new Map(runs.map((run) => [run.periodKey.split('#')[1], run.triggerSource]));
    expect(byNo.get('1')).toBe('MANUAL');
    expect(byNo.get('2')).toBe('KEEPER');
    expect(runs.map((run) => run.periodKey).sort()).toEqual(
      [1, 2].map((no) => `${runs[0].periodKey.split('#')[0]}#${no}`),
    );

    const log = await listDistributionRuns({ limit: 10 });
    expect(log.ok).toBe(true);
    if (!log.ok) return;
    expect(log.data.map((row) => row.runNo).sort()).toEqual([1, 2]);
  });
});

describe('ca 5 — số dư tăng dưới ngưỡng tối thiểu thì không mở kỳ', () => {
  it('mặc định trong mã chặn mức tăng nhỏ', async () => {
    await seedHolder(holderWallets(1)[0], 10n);
    setProfitPool(BigInt(DISTRIBUTION_MIN_NEW_BALANCE) - 1n);

    const view = await cycleOk();

    expect(view.outcome).toBe('BELOW_MIN_NEW_BALANCE');
    expect(await listPeriods()).toHaveLength(0);
    expect(fault.batchCalls).toBe(0);
  });

  it('ngưỡng cấu hình được, và giá trị cấu hình thắng mặc định', async () => {
    await seedHolder(holderWallets(1)[0], 10n);
    await setConfigValue(CONFIG_KEYS.distributionMinNewBalance, '10000', 'bigint');
    setProfitPool(5_000n);

    const view = await cycleOk();

    expect(view.outcome).toBe('BELOW_MIN_NEW_BALANCE');
    expect(await listPeriods()).toHaveLength(0);
  });

  it('đúng ngưỡng thì chờ Kiểm soát viên duyệt (FE-08: keeper không mở kỳ)', async () => {
    await seedHolder(holderWallets(1)[0], 10n);
    await setConfigValue(CONFIG_KEYS.distributionMinNewBalance, '5000', 'bigint');
    setProfitPool(5_000n);

    const view = await cycleOk();

    expect(view.outcome).toBe('AWAITING_APPROVAL');
    expect(await listPeriods()).toHaveLength(0);
  });
});

describe('ca 6: quỹ hụt so với tổng dự trữ thì dừng và ghi cảnh báo', () => {
  async function shortfall() {
    for (const wallet of holderWallets(6)) await seedHolder(wallet, 1n);
    setProfitPool(6_001n);
    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '2', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '1', 'number');
    await approveOk();
    setProfitPool(1_000n);
  }

  it('từ chối với mã INSUFFICIENT_PROFIT_POOL, không gửi lô và không mở kỳ mới', async () => {
    await shortfall();
    const calls = fault.batchCalls;

    const result = await runDistributionCycle({ chain: CHAIN });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('INSUFFICIENT_PROFIT_POOL');
    expect(result.error).toContain('THẤP HƠN tổng dự trữ');
    expect(fault.batchCalls).toBe(calls);
    expect(await listPeriods()).toHaveLength(1);
  });

  it('để lại dòng mốc chạy THẤT BẠI và một bản ghi kiểm toán', async () => {
    await shortfall();

    await runDistributionCycle({ chain: CHAIN });

    const runs = (await listRuns()).filter((run) => run.status === 'FAILED');
    expect(runs).toHaveLength(1);
    expect(runs[0].error).toContain('THẤP HƠN tổng dự trữ');

    const audit = await distributionAudit();
    expect(
      audit.some((row) => row.outcome === 'FAILURE' && row.detail?.includes('THẤP HƠN tổng dự trữ')),
    ).toBe(true);
  });

  it('số dư thấp hơn mốc hiển thị KHÔNG còn là bất thường khi quỹ đủ dự trữ', async () => {
    await setConfigValue(CONFIG_KEYS.distributionLastSettledBalance, '5000', 'bigint');
    setProfitPool(0n);

    const view = await cycleOk();

    expect(view.outcome).toBe('NO_NEW_FUNDS');
    expect(await readMark()).toBe('5000');
  });
});

describe('ca 7 — kỳ chưa xong sau số vòng cấu hình thì có cảnh báo', () => {
  async function seedSlowPeriod() {
    const wallets = holderWallets(5);
    for (const wallet of wallets) await seedHolder(wallet, 1n);
    setProfitPool(5_000n);
    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '1', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '1', 'number');
    await setConfigValue(CONFIG_KEYS.distributionStuckAfterRuns, '2', 'number');
    return wallets;
  }

  it('vòng trong ngưỡng chưa cảnh báo', async () => {
    await seedSlowPeriod();

    const first = await approveOk();

    expect(first.outcome).toBe('PARTIAL');
    const runs = await listRuns();
    expect(runs[0]).toMatchObject({ status: 'SUCCESS', error: null });
  });

  it('vòng chạm ngưỡng thì ghi cảnh báo vào mốc chạy VÀ sổ kiểm toán', async () => {
    await seedSlowPeriod();
    await approveOk();

    const second = await cycleOk();

    expect(second.stuck).toBe(true);
    expect(second.message).toContain('CẢNH BÁO');

    const stuckRun = (await listRuns()).find((run) => run.periodKey.endsWith('#2'));
    expect(stuckRun?.status).toBe('FAILED');
    expect(stuckRun?.error).toContain('CẢNH BÁO');

    const audit = await distributionAudit();
    expect(
      audit.some((row) => row.outcome === 'FAILURE' && row.detail?.includes('CẢNH BÁO')),
    ).toBe(true);
  });

  it('ngưỡng đọc từ tham số hệ thống, không viết cứng', async () => {
    const wallets = holderWallets(5);
    for (const wallet of wallets) await seedHolder(wallet, 1n);
    setProfitPool(5_000n);
    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '1', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '1', 'number');
    await setConfigValue(
      CONFIG_KEYS.distributionStuckAfterRuns,
      String(DISTRIBUTION_STUCK_AFTER_RUNS + 2),
      'number',
    );

    await approveOk();
    await cycleOk();
    const third = await cycleOk();

    expect(third.runNo).toBe(3);
    expect(third.stuck).toBe(false);
  });

  it('cảnh báo KHÔNG làm mất phần đã chia: các vòng sau vẫn chia tiếp tới hết', async () => {
    const wallets = await seedSlowPeriod();

    await approveOk();
    for (let i = 0; i < 4; i += 1) await cycleOk();

    expect(await paymentBalances(wallets)).toEqual([1_000n, 1_000n, 1_000n, 1_000n, 1_000n]);
    expect(await readMark()).toBe('0');
  });
});

describe('ca 8 — vai không có distribution:execute bị chặn', () => {
  it.each(['CONTROLLER', 'SELLER', 'INVESTOR'])('vai %s bị từ chối', async (role) => {
    await seedHolder(holderWallets(1)[0], 10n);
    setProfitPool(1_000_000n);
    actAs(role);

    const result = await runDistributionCycle({ chain: CHAIN });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('FORBIDDEN');
    expect(await listPeriods()).toHaveLength(0);
    expect(await listRuns()).toHaveLength(0);
  });

  it('lần bị chặn vẫn để lại vết trong sổ kiểm toán', async () => {
    setProfitPool(1_000_000n);
    actAs('CONTROLLER');

    await runDistributionCycle({ chain: CHAIN });

    const audit = await distributionAudit();
    expect(audit.some((row) => row.outcome === 'DENIED' && row.actorRole === 'CONTROLLER')).toBe(true);
  });

  it('chain sai dạng bị chặn ở validate', async () => {
    const result = await runDistributionCycle({ chain: 'polygon' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('VALIDATION');
  });
});

describe('đột biến 1 — hai vòng đồng thời không chia trùng', () => {
  async function seedTwoHolders() {
    const [a, b] = holderWallets(2);
    await seedHolder(a, 1n);
    await seedHolder(b, 1n);
    setProfitPool(1_000n);
    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '1', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '1', 'number');
    expect((await approveOk()).outcome).toBe('PARTIAL');
    return [a, b] as const;
  }

  it('chỉ một vòng chia, vòng còn lại dừng ngay', async () => {
    await seedTwoHolders();
    fault.onPoolBalance = barrier(2);

    const results = await Promise.all([
      runDistributionCycle({ chain: CHAIN }),
      runDistributionCycle({ chain: CHAIN }),
    ]);

    const outcomes = results
      .map((r) => (r.ok ? r.data.outcome : `err:${r.code}`))
      .sort();
    expect(outcomes).toEqual(['ALREADY_RUNNING', 'DISTRIBUTED']);
  });

  it('chỉ một kỳ và chỉ gửi số lô của một vòng', async () => {
    await seedTwoHolders();
    const before = fault.batchCalls;
    fault.onPoolBalance = barrier(2);

    await Promise.all([
      runDistributionCycle({ chain: CHAIN }),
      runDistributionCycle({ chain: CHAIN }),
    ]);

    expect(await listPeriods()).toHaveLength(1);
    expect(fault.batchCalls).toBe(before + 1);
  });

  it('tổng tiền đã chia KHÔNG vượt tổng tiền của kỳ', async () => {
    const [a, b] = await seedTwoHolders();
    fault.onPoolBalance = barrier(2);

    await Promise.all([
      runDistributionCycle({ chain: CHAIN }),
      runDistributionCycle({ chain: CHAIN }),
    ]);

    const balances = await paymentBalances([a, b]);
    expect(balances).toEqual([500n, 500n]);
    expect(balances.reduce((total, value) => total + value, 0n)).toBeLessThanOrEqual(1_000n);
    expect(await getLedger(CHAIN).profitPoolBalance()).toBe(0n);
  });

  it('vòng bị dừng KHÔNG ghi dòng mốc chạy thứ hai cho cùng số vòng', async () => {
    await seedTwoHolders();
    fault.onPoolBalance = barrier(2);

    await Promise.all([
      runDistributionCycle({ chain: CHAIN }),
      runDistributionCycle({ chain: CHAIN }),
    ]);

    const runs = await listRuns();
    expect(runs.map((run) => run.periodKey.split('#')[1]).sort()).toEqual(['1', '2']);
  });

  it('hai vòng đồng thời trên kỳ ĐANG DỞ: chỉ một vòng gửi lô', async () => {
    const wallets = holderWallets(6);
    for (const wallet of wallets) await seedHolder(wallet, 1n);
    setProfitPool(6_000n);
    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '2', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '2', 'number');

    const first = await approveOk();
    expect(first.outcome).toBe('PARTIAL');
    const batchesAfterFirstRun = fault.batchCalls;

    fault.onPoolBalance = barrier(2);
    const results = await Promise.all([
      runDistributionCycle({ chain: CHAIN }),
      runDistributionCycle({ chain: CHAIN }),
    ]);

    const outcomes = results.map((r) => (r.ok ? r.data.outcome : `err:${r.code}`)).sort();
    expect(outcomes).toEqual(['ALREADY_RUNNING', 'DISTRIBUTED']);
    expect(fault.batchCalls).toBe(batchesAfterFirstRun + 1);
    expect(await paymentBalances(wallets)).toEqual([
      1_000n, 1_000n, 1_000n, 1_000n, 1_000n, 1_000n,
    ]);
  });
});

describe('đột biến 2 — lô lỗi không đánh dấu nhầm, vòng sau chia đúng cho ví còn thiếu', () => {
  async function seedThreeOneEach() {
    const wallets = holderWallets(3);
    for (const wallet of wallets) await seedHolder(wallet, 1n);
    setProfitPool(3_000n);
    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '1', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '5', 'number');
    return wallets;
  }

  it('mốc số dư không đổi khi còn ví chưa nhận', async () => {
    await seedThreeOneEach();
    fault.failBatch = 2;

    const view = await approveOk();

    expect(view.outcome).toBe('PARTIAL');
    expect(view.run?.failed).toBe(1);
    expect(view.run?.outstanding).toBe(1);
    expect(await readMark()).toBe('chưa có dòng nào');
  });

  it('ví trong lô lỗi KHÔNG bị đánh dấu đã nhận và chưa nhận đồng nào', async () => {
    await seedThreeOneEach();
    fault.failBatch = 2;

    const view = await approveOk();

    const failedWallet = fault.batchWallets[1][0];

    expect(await paymentBalances([failedWallet])).toEqual([0n]);

    const rows = await getDistributionStore().listPayouts({
      periodId: view.period.id,
      limit: 100,
    });
    const failedRow = rows.find(
      (row) => row.investorWallet.toLowerCase() === failedWallet.toLowerCase(),
    );
    expect(failedRow?.status).toBe('FAILED');
    expect(failedRow?.txHash).toBeNull();
  });

  it('vòng sau chia đúng cho ví còn thiếu, không trả lần hai cho ví đã nhận', async () => {
    const wallets = await seedThreeOneEach();
    fault.failBatch = 2;
    const first = await approveOk();
    const failedWallet = fault.batchWallets[1][0];

    fault.failBatch = null;
    const second = await cycleOk();

    expect(second.periodId).toBe(first.period.id);
    expect(second.outcome).toBe('DISTRIBUTED');
    expect(second.batches).toBe(1);
    expect(fault.batchWallets[fault.batchWallets.length - 1]).toEqual([failedWallet]);

    expect(await paymentBalances(wallets)).toEqual([1_000n, 1_000n, 1_000n]);
    expect(await readMark()).toBe('0');
  });
});

describe('ví lợi nhuận thiếu tiền giữa kỳ thì dừng, không chia một phần rồi bỏ dở', () => {
  it('từ chối với mã INSUFFICIENT_PROFIT_POOL và không gửi lô nào', async () => {
    const wallets = holderWallets(4);
    for (const wallet of wallets) await seedHolder(wallet, 1n);
    setProfitPool(4_000n);
    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '1', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '1', 'number');

    await approveOk();
    const batchesAfterFirstRun = fault.batchCalls;

    setProfitPool(500n);
    const result = await runDistributionCycle({ chain: CHAIN });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('INSUFFICIENT_PROFIT_POOL');
    expect(fault.batchCalls).toBe(batchesAfterFirstRun);

    const failedRun = (await listRuns()).find((run) => run.status === 'FAILED');
    expect(failedRun?.periodKey.startsWith('idle#')).toBe(true);
    expect(failedRun?.error).toContain('phải nạp bù');
  });
});

describe('ca 9 — route handler chỉ chạy khi có khoá bí mật đúng', () => {
  async function seedReadyToDistribute() {
    const [a, b] = holderWallets(2);
    await seedHolder(a, 1n);
    await seedHolder(b, 1n);
    setProfitPool(1_000n);
    return [a, b] as const;
  }

  async function expectNothingHappened() {
    expect(await listPeriods()).toHaveLength(0);
    expect(await listRuns()).toHaveLength(0);
    expect(fault.batchCalls).toBe(0);
  }

  it('không có header thì từ chối 401', async () => {
    await seedReadyToDistribute();
    process.env.KEEPER_SECRET = SECRET;
    resetServerEnvCache();

    const response = await callKeeper(null);

    expect(response.status).toBe(401);
    await expectNothingHappened();
  });

  it('khoá sai thì từ chối 401', async () => {
    await seedReadyToDistribute();
    process.env.KEEPER_SECRET = SECRET;
    resetServerEnvCache();

    const response = await callKeeper('b'.repeat(KEEPER_SECRET_MIN_LENGTH));

    expect(response.status).toBe(401);
    await expectNothingHappened();
  });

  it('khoá đúng độ dài nhưng lệch một ký tự vẫn bị từ chối', async () => {
    await seedReadyToDistribute();
    process.env.KEEPER_SECRET = SECRET;
    resetServerEnvCache();

    const response = await callKeeper(`${SECRET.slice(0, -1)}b`);

    expect(response.status).toBe(401);
    await expectNothingHappened();
  });

  it('chưa cấu hình KEEPER_SECRET thì từ chối MỌI khoá', async () => {
    await seedReadyToDistribute();
    delete process.env.KEEPER_SECRET;
    resetServerEnvCache();

    const withToken = await callKeeper(SECRET);
    const withoutToken = await callKeeper(null);

    expect(withToken.status).toBe(401);
    expect(withoutToken.status).toBe(401);
    await expectNothingHappened();
  });

  it('câu trả lời không nói khoá đã cấu hình hay chưa', async () => {
    process.env.KEEPER_SECRET = SECRET;
    resetServerEnvCache();
    const wrongKey = (await (await callKeeper('c'.repeat(KEEPER_SECRET_MIN_LENGTH))).json()) as {
      error: string;
    };

    delete process.env.KEEPER_SECRET;
    resetServerEnvCache();
    const noKey = (await (await callKeeper(SECRET)).json()) as { error: string };

    expect(wrongKey.error).toBe(noKey.error);
  });

  it('khoá đúng thì chạy một vòng thật: chưa duyệt thì chờ, kỳ đã duyệt dở thì chia tiếp', async () => {
    const [a, b] = await seedReadyToDistribute();
    process.env.KEEPER_SECRET = SECRET;
    resetServerEnvCache();

    const waiting = await callKeeper(SECRET);
    const waitingPayload = (await waiting.json()) as { ok: boolean; data: { outcome: string } };
    expect(waiting.status).toBe(200);
    expect(waitingPayload.data.outcome).toBe('AWAITING_APPROVAL');
    expect(await paymentBalances([a, b])).toEqual([0n, 0n]);

    await setConfigValue(CONFIG_KEYS.distributionBatchSize, '1', 'number');
    await setConfigValue(CONFIG_KEYS.distributionMaxBatchesPerRun, '1', 'number');
    await approveOk();
    process.env.KEEPER_SECRET = SECRET;
    resetServerEnvCache();

    const response = await callKeeper(SECRET);
    const payload = (await response.json()) as { ok: boolean; data: { outcome: string } };

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
    expect(payload.data.outcome).toBe('DISTRIBUTED');
    expect(await paymentBalances([a, b])).toEqual([500n, 500n]);
  });

  it('thân yêu cầu trống thì lấy chain mặc định của bản triển khai', async () => {
    await seedReadyToDistribute();
    process.env.KEEPER_SECRET = SECRET;
    process.env.NEXT_PUBLIC_DEFAULT_CHAIN = CHAIN;
    resetServerEnvCache();

    const response = await callKeeper(SECRET, {});
    const payload = (await response.json()) as { ok: boolean; data: { chain: string } };

    expect(response.status).toBe(200);
    expect(payload.data.chain).toBe(CHAIN);
  });

  it('vai không có quyền vẫn bị RBAC chặn dù khoá đúng', async () => {
    await seedReadyToDistribute();
    process.env.KEEPER_SECRET = SECRET;
    actAs('CONTROLLER');

    const response = await callKeeper(SECRET);

    expect(response.status).toBe(403);
    expect(await listPeriods()).toHaveLength(0);
  });

  it('công việc dọn lệnh treo cũng đi qua điểm vào này', async () => {
    process.env.KEEPER_SECRET = SECRET;
    resetServerEnvCache();

    const response = await callKeeper(SECRET, { job: 'expire-orders' });
    const payload = (await response.json()) as { ok: boolean; data: { expired: number } };

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
    expect(payload.data.expired).toBe(0);
  });

  it('tên công việc lạ bị từ chối 400 và không chạy gì', async () => {
    await seedReadyToDistribute();
    process.env.KEEPER_SECRET = SECRET;
    resetServerEnvCache();

    const response = await callKeeper(SECRET, { job: 'chuyen-het-tien-cho-toi' });

    expect(response.status).toBe(400);
    await expectNothingHappened();
  });
});
