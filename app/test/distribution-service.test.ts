import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONFIG_KEYS,
  DISTRIBUTION_BATCH_SIZE,
  WPT_ISSUE_PRICE_VND,
} from '@/lib/config/issue-terms';
import type { ILedgerPort, TxResult } from '@/lib/ledger/ledger.port';

const fault = vi.hoisted(() => ({
  batchCalls: 0,
  batchWallets: [] as string[][],
  failBatch: null as null | number,
  failMode: 'throw' as 'throw' | 'receipt-failed',
  failedTxHash: null as string | null,
  onBatch: null as null | ((wallets: readonly string[]) => Promise<void>),
}));

vi.mock('@/lib/ledger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/ledger')>();
  return {
    ...actual,
    getLedger: (...args: Parameters<typeof actual.getLedger>): ILedgerPort => {
      const real = actual.getLedger(...args);
      return {
        ...real,
        async distributeBatch(snapshotId: number, wallets: readonly string[]): Promise<TxResult> {
          fault.batchCalls += 1;
          fault.batchWallets.push([...wallets]);
          if (fault.onBatch) await fault.onBatch(wallets);

          if (fault.failBatch === fault.batchCalls) {
            if (fault.failMode === 'throw') {
              throw new actual.LedgerError(
                real.chain,
                'distributeBatch',
                'Mất kết nối RPC khi gửi lô chia lợi nhuận.',
              );
            }
            fault.failedTxHash = `0x${'e'.repeat(64)}`;
            return { txHash: fault.failedTxHash, status: 'PENDING' };
          }
          return real.distributeBatch(snapshotId, wallets);
        },
        async waitReceipt(txHash: string, timeoutMs?: number): Promise<TxResult> {
          if (fault.failedTxHash !== null && txHash === fault.failedTxHash) {
            return { txHash, status: 'FAILED', reason: 'Giao dịch chia lô bị revert on-chain.' };
          }
          return real.waitReceipt(txHash, timeoutMs);
        },
      };
    },
  };
});

const { resetServerEnvCache } = await import('@/lib/config/env');
const { resetMockLedger, seedMockLedger } = await import('@/lib/ledger/mock.adapter');
const { getLedger } = await import('@/lib/ledger');
const {
  getConfigStore,
  getDistributionStore,
  getOrderStore,
  getStore,
  resetMemoryStore,
  resetStoreCache,
} = await import('@/lib/store');
const { distributePeriod, getDistributionPeriod, openPeriod, previewDistribution } = await import(
  '@/lib/bank/distribution.service'
);

const CHAIN = 'mock';

const ALICE = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const BOB = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const CAROL = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const DUST_WALLET = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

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

function fundProfitPool(amount: bigint) {
  seedMockLedger({ profitPool: amount });
}

const HOLDERS = DISTRIBUTION_BATCH_SIZE * 2 + 20;
const EXPECTED_BATCHES = 3;

const WPT_EACH = 1n;
const SHARE_EACH = 1_000n;

function holderWallets(count: number): string[] {
  return Array.from(
    { length: count },
    (_, index) => `0x${'b'.repeat(36)}${index.toString(16).padStart(4, '0')}`,
  );
}

async function seedManyHolders(): Promise<string[]> {
  const wallets = holderWallets(HOLDERS);
  for (const wallet of wallets) await seedHolder(wallet, WPT_EACH);
  fundProfitPool(BigInt(HOLDERS) * SHARE_EACH);
  return wallets;
}

async function setBatchSize(size: number) {
  await getConfigStore().setConfig({
    key: CONFIG_KEYS.distributionBatchSize,
    value: String(size),
    type: 'number',
    changedBy: 'TELLER',
  });
}

async function setDustWallet(wallet: string) {
  await getConfigStore().setConfig({
    key: CONFIG_KEYS.distributionDustWallet,
    value: wallet,
    type: 'string',
    changedBy: 'TELLER',
  });
}

async function distributeOk(periodId: string) {
  const result = await distributePeriod({ chain: CHAIN, periodId });
  expect(result.ok, result.ok ? '' : result.error).toBe(true);
  if (!result.ok) throw new Error('không chia được');
  return result.data;
}

async function paymentBalances(wallets: readonly string[]): Promise<bigint[]> {
  const ledger = getLedger(CHAIN);
  const out: bigint[] = [];
  for (const wallet of wallets) out.push(await ledger.paymentBalanceOf(wallet));
  return out;
}

async function payoutsByWallet(periodId: string) {
  const rows = await getDistributionStore().listPayouts({ periodId, limit: 1_000 });
  return new Map(rows.map((row) => [row.investorWallet.toLowerCase(), row]));
}

async function openPeriodOk(periodKey: string) {
  const result = await openPeriod({ chain: CHAIN, periodKey });
  expect(result.ok, result.ok ? '' : result.error).toBe(true);
  if (!result.ok) throw new Error('không mở được kỳ');
  await approveInStore(result.data.id, result.data.totalAmount);
  return result.data;
}

async function approveInStore(periodId: string, amount: string) {
  const approved = await getDistributionStore().setApproval({
    id: periodId,
    from: null,
    approvalStatus: 'APPROVED',
    approvedAmount: amount,
    approvedBy: 'kiem-thu',
    approvedAt: new Date().toISOString(),
  });
  expect(approved?.approvalStatus).toBe('APPROVED');
}

async function snapshotStores() {
  return {
    periods: await getDistributionStore().listPeriods({ limit: 500 }),
    payouts: await getDistributionStore().listPayouts({ limit: 500 }),
    orders: await getOrderStore().listOrders({ limit: 500 }),
    audit: await getStore().listAudit({ limit: 500 }),
  };
}

beforeEach(() => {
  fault.batchCalls = 0;
  fault.batchWallets = [];
  fault.failBatch = null;
  fault.failMode = 'throw';
  fault.failedTxHash = null;
  fault.onBatch = null;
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
  resetServerEnvCache();
  resetStoreCache();
});

describe('ca 1 — hai ví 70 và 30 phần trăm nhận đúng số tiền', () => {
  it('mở kỳ chốt đúng tổng tiền, tổng cung và mã ảnh chụp', async () => {
    await seedHolder(ALICE, 70n);
    await seedHolder(BOB, 30n);
    fundProfitPool(1_000_000n);

    const period = await openPeriodOk('mock:2026-Q1');

    expect(period).toMatchObject({
      periodKey: 'mock:2026-Q1',
      chain: CHAIN,
      totalAmount: '1000000',
      totalSupplyAt: '100',
      status: 'OPEN',
      completedAt: null,
    });
    expect(period.snapshotId).toBe(1);
  });

  it('xem trước phân bổ đúng tỷ lệ 70/30, không còn phần dư', async () => {
    await seedHolder(ALICE, 70n);
    await seedHolder(BOB, 30n);
    fundProfitPool(1_000_000n);
    const period = await openPeriodOk('mock:2026-Q1');

    const preview = await previewDistribution({ chain: CHAIN, periodId: period.id });

    expect(preview.ok, preview.ok ? '' : preview.error).toBe(true);
    if (!preview.ok) return;

    const byWallet = new Map(preview.data.allocations.map((a) => [a.investorWallet, a]));
    expect(byWallet.get(ALICE)).toMatchObject({ balanceAt: '70', amount: '700000' });
    expect(byWallet.get(BOB)).toMatchObject({ balanceAt: '30', amount: '300000' });
    expect(preview.data.allocated).toBe('1000000');
    expect(preview.data.dust).toBe('0');
  });

  it('ví nắm tỷ lệ rất nhỏ vẫn được chia lớn hơn 0', async () => {
    await seedHolder(ALICE, 1n);
    await seedHolder(BOB, 9_999n);
    fundProfitPool(1_000_000n);
    const period = await openPeriodOk('mock:2026-Q1');

    const preview = await previewDistribution({ chain: CHAIN, periodId: period.id });
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    const alice = preview.data.allocations.find((a) => a.investorWallet === ALICE);
    expect(BigInt(alice?.amount ?? '0')).toBe(100n);
  });
});

describe('ca 2 — ví mua WPT sau thời điểm chốt được chia 0', () => {
  it('ví xuất hiện sau ảnh chụp có mặt trong danh sách nhưng phần chia bằng 0', async () => {
    await seedHolder(ALICE, 100n);
    fundProfitPool(500_000n);
    const period = await openPeriodOk('mock:2026-Q1');

    await seedHolder(BOB, 400n);

    const preview = await previewDistribution({ chain: CHAIN, periodId: period.id });
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    const byWallet = new Map(preview.data.allocations.map((a) => [a.investorWallet, a]));
    expect(byWallet.get(BOB)).toMatchObject({ balanceAt: '0', amount: '0' });
    expect(byWallet.get(ALICE)).toMatchObject({ balanceAt: '100', amount: '500000' });
    expect(preview.data.allocated).toBe('500000');
  });

  it('tổng cung của kỳ là tổng cung TẠI ảnh chụp, không phải tổng cung hiện tại', async () => {
    await seedHolder(ALICE, 100n);
    fundProfitPool(500_000n);
    const period = await openPeriodOk('mock:2026-Q1');

    await seedHolder(BOB, 400n);

    expect(period.totalSupplyAt).toBe('100');
    expect(await getLedger(CHAIN).tokenInfo()).toMatchObject({ totalSupply: 500n });
  });
});

describe('IN-01 - danh sách ví Transfer giữ đúng quyền tại snapshot', () => {
  it('ví chuyển hết WPT sau snapshot vẫn nhận phần cũ; ví nhận sau snapshot nhận 0', async () => {
    const ledger = getLedger(CHAIN);
    await ledger.whitelist(ALICE);
    await ledger.whitelist(BOB);
    await ledger.mint(ALICE, 100n);
    fundProfitPool(1_000n);
    const period = await openPeriodOk('mock:2026-IN01');

    await ledger.transfer(ALICE, BOB, 100n);
    const run = await distributeOk(period.id);
    expect(run.outstanding).toBe(0);
    expect(await paymentBalances([ALICE, BOB])).toEqual([1_000n, 0n]);

    const rows = await payoutsByWallet(period.id);
    expect(rows.get(ALICE.toLowerCase())).toMatchObject({ balanceAt: '100', amount: '1000' });
    expect(rows.get(BOB.toLowerCase())).toMatchObject({ balanceAt: '0', amount: '0' });
  });
});

describe('xem trước là hàm đọc', () => {
  it('không thêm dòng nào vào bất kỳ bảng nào, kể cả sổ kiểm toán', async () => {
    await seedHolder(ALICE, 70n);
    await seedHolder(BOB, 30n);
    fundProfitPool(1_000_000n);
    const period = await openPeriodOk('mock:2026-Q1');

    const before = await snapshotStores();
    const preview = await previewDistribution({ chain: CHAIN, periodId: period.id });
    expect(preview.ok).toBe(true);
    const after = await snapshotStores();

    expect(after).toEqual(before);
  });

  it('kỳ không tồn tại thì trả lỗi trạng thái kỳ, không ném ra ngoài', async () => {
    const preview = await previewDistribution({
      chain: CHAIN,
      periodId: '00000000-0000-4000-8000-000000000000',
    });

    expect(preview.ok).toBe(false);
    if (preview.ok) return;
    expect(preview.code).toBe('PERIOD_STATE');
  });

  it('mã kỳ sai dạng bị chặn ở validate', async () => {
    const preview = await previewDistribution({ chain: CHAIN, periodId: 'khong-phai-uuid' });

    expect(preview.ok).toBe(false);
    if (preview.ok) return;
    expect(preview.code).toBe('VALIDATION');
  });
});

describe('ca 4 — ví chia lợi nhuận không có tiền thì không mở được kỳ', () => {
  it('từ chối với mã INSUFFICIENT_PROFIT_POOL và không tốn ảnh chụp nào', async () => {
    await seedHolder(ALICE, 100n);

    const result = await openPeriod({ chain: CHAIN, periodKey: 'mock:2026-Q1' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('INSUFFICIENT_PROFIT_POOL');

    expect(await getDistributionStore().listPeriods({ limit: 10 })).toEqual([]);

    await expect(getLedger(CHAIN).balanceOfAt(ALICE, 1)).rejects.toThrow(/không tồn tại/i);
  });

  it('lần bị từ chối được ghi vào sổ kiểm toán', async () => {
    await seedHolder(ALICE, 100n);

    await openPeriod({ chain: CHAIN, periodKey: 'mock:2026-Q1' });

    const audit = await getStore().listAudit({ limit: 10 });
    const failure = audit.find(
      (entry) => entry.action === 'distribution:snapshot' && entry.outcome === 'FAILURE',
    );
    expect(failure, 'phải có bản ghi FAILURE để kênh (audit) thấy được').toBeDefined();
    expect(failure?.detail).toMatch(/không có VNDB/i);
  });

  it('tổng cung bằng 0 thì từ chối với mã NO_CIRCULATING_SUPPLY', async () => {
    fundProfitPool(1_000_000n);

    const result = await openPeriod({ chain: CHAIN, periodKey: 'mock:2026-Q1' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('NO_CIRCULATING_SUPPLY');
    expect(await getDistributionStore().listPeriods({ limit: 10 })).toEqual([]);
  });
});

describe('ca 5 — mã kỳ trùng thì từ chối', () => {
  it('lần mở thứ hai bị từ chối, chỉ còn một kỳ và không tốn ảnh chụp thứ hai', async () => {
    await seedHolder(ALICE, 100n);
    fundProfitPool(1_000_000n);
    await openPeriodOk('mock:2026-Q1');

    const second = await openPeriod({ chain: CHAIN, periodKey: 'mock:2026-Q1' });

    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.code).toBe('PERIOD_STATE');
    expect(await getDistributionStore().listPeriods({ limit: 10 })).toHaveLength(1);
    await expect(getLedger(CHAIN).balanceOfAt(ALICE, 2)).rejects.toThrow(/không tồn tại/i);
  });

  it('lần đọc trước khi ghi bị vô hiệu thì ràng buộc duy nhất vẫn chặn', async () => {
    await seedHolder(ALICE, 100n);
    fundProfitPool(1_000_000n);
    await openPeriodOk('mock:2026-Q1');

    vi.spyOn(getDistributionStore(), 'findPeriodByKey').mockResolvedValue(null);
    fundProfitPool(2_000_000n);

    const second = await openPeriod({ chain: CHAIN, periodKey: 'mock:2026-Q1' });

    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.code).toBe('PERIOD_STATE');
    expect(second.error).toMatch(/tiến trình khác/i);

    vi.restoreAllMocks();
    expect(await getDistributionStore().listPeriods({ limit: 10 })).toHaveLength(1);
  });

  it('mã kỳ khác: bị từ chối khi kỳ đầu còn hoạt động, mở được với ảnh chụp mới khi kỳ đầu xong', async () => {
    await seedHolder(ALICE, 100n);
    fundProfitPool(1_000_000n);
    const first = await openPeriodOk('mock:2026-Q1');

    fundProfitPool(2_000_000n);
    const blocked = await openPeriod({ chain: CHAIN, periodKey: 'mock:2026-Q2' });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error).toMatch(/đang có kỳ chia hoạt động/);

    await distributeOk(first.id);
    const second = await openPeriodOk('mock:2026-Q2');

    expect(second.snapshotId).toBe(first.snapshotId + 1);
    expect(second.totalAmount).toBe('1000000');
  });
});

describe('đọc trạng thái kỳ', () => {
  it('tra được theo mã kỳ, không chỉ theo mã trong cơ sở dữ liệu', async () => {
    await seedHolder(ALICE, 100n);
    fundProfitPool(1_000_000n);
    const period = await openPeriodOk('mock:2026-Q1');

    const byKey = await getDistributionPeriod({ chain: CHAIN, periodKey: 'mock:2026-Q1' });

    expect(byKey.ok, byKey.ok ? '' : byKey.error).toBe(true);
    if (!byKey.ok) return;
    expect(byKey.data.period.id).toBe(period.id);
    expect(byKey.data.outstanding).toBe(0);
    expect(byKey.data.paidAmount).toBe('0');
  });

  it('truyền cả hai mã, hoặc không truyền mã nào, đều bị chặn ở validate', async () => {
    const both = await getDistributionPeriod({
      chain: CHAIN,
      periodId: '00000000-0000-4000-8000-000000000000',
      periodKey: 'mock:2026-Q1',
    });
    const neither = await getDistributionPeriod({ chain: CHAIN });

    for (const result of [both, neither]) {
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.code).toBe('VALIDATION');
    }
  });

  it('kỳ của chuỗi khác bị từ chối', async () => {
    await seedHolder(ALICE, 100n);
    fundProfitPool(1_000_000n);
    const period = await openPeriodOk('mock:2026-Q1');

    const other = await getDistributionPeriod({ chain: 'hardhat-local', periodId: period.id });

    expect(other.ok).toBe(false);
    if (other.ok) return;
    expect(other.code).toBe('PERIOD_STATE');
    expect(other.error).toMatch(/thuộc chain/i);
  });

  it.each([['INVESTOR'], ['SELLER'], ['CONTROLLER']])(
    'vai %s đọc được trạng thái kỳ hay không, theo đúng bảng RBAC',
    async (role) => {
      const { can } = await import('@/lib/rbac');
      await seedHolder(ALICE, 100n);
      fundProfitPool(1_000_000n);
      const period = await openPeriodOk('mock:2026-Q1');

      actAs(role);
      const result = await getDistributionPeriod({ chain: CHAIN, periodId: period.id });

      expect(result.ok).toBe(can(role as never, 'reconcile:read'));
    },
  );
});

describe('ca 3 — tổng đã chia cộng phần dư bằng đúng tổng tiền của kỳ', () => {
  const HOLDERS_3 = [ALICE, BOB, CAROL];
  const POOL = 100n;
  const SHARE = 33n;
  const DUST = 1n;

  async function openThreeWayPeriod() {
    for (const wallet of HOLDERS_3) await seedHolder(wallet, 1n);
    fundProfitPool(POOL);
    return openPeriodOk('mock:2026-Q1');
  }

  it('tổng hồ sơ cộng phần dư bằng tổng tiền, và phần dư ghi nhận cho ví chỉ định', async () => {
    await setDustWallet(DUST_WALLET);
    const period = await openThreeWayPeriod();

    const run = await distributeOk(period.id);

    expect(run.dustWallet).toBe(DUST_WALLET);
    expect(run.dust).toBe(DUST.toString());
    expect(run.paidAmount).toBe((SHARE * 3n).toString());
    expect(BigInt(run.paidAmount) + BigInt(run.dust)).toBe(POOL);
  });

  it('số trong sổ khớp SỐ DƯ THẬT trên chuỗi, và phần dư nằm lại trong ví lợi nhuận', async () => {
    await setDustWallet(DUST_WALLET);
    const period = await openThreeWayPeriod();

    await distributeOk(period.id);

    expect(await paymentBalances(HOLDERS_3)).toEqual([SHARE, SHARE, SHARE]);

    const rows = await payoutsByWallet(period.id);
    for (const wallet of HOLDERS_3) {
      expect(rows.get(wallet.toLowerCase())).toMatchObject({ amount: SHARE.toString(), status: 'PAID' });
    }

    expect(await getLedger(CHAIN).profitPoolBalance()).toBe(DUST);
    expect(await getLedger(CHAIN).reservedProfit()).toBe(DUST);
  });

  it('chưa cấu hình ví nhận phần dư thì phần dư giữ lại trong ví lợi nhuận', async () => {
    const period = await openThreeWayPeriod();

    const run = await distributeOk(period.id);

    expect(run.dustWallet).toBeNull();
    expect(run.dust).toBe(DUST.toString());
    expect(await getLedger(CHAIN).profitPoolBalance()).toBe(DUST);
  });

  it('xem trước và lúc chia cho ra cùng một con số', async () => {
    const period = await openThreeWayPeriod();

    const preview = await previewDistribution({ chain: CHAIN, periodId: period.id });
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    const run = await distributeOk(period.id);

    expect(run.paidAmount).toBe(preview.data.allocated);
    expect(run.dust).toBe(preview.data.dust);
  });
});

describe(`ca 6 — ${HOLDERS} ví với lô ${DISTRIBUTION_BATCH_SIZE} thì gửi ${EXPECTED_BATCHES} lô`, () => {
  it('gọi distributeBatch đúng số lần, không ví nào bị sót và không ví nào lặp', async () => {
    const wallets = await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');

    const run = await distributeOk(period.id);

    expect(run.batchSize).toBe(DISTRIBUTION_BATCH_SIZE);
    expect(run.batches).toBe(EXPECTED_BATCHES);
    expect(fault.batchCalls).toBe(EXPECTED_BATCHES);

    for (const group of fault.batchWallets) {
      expect(group.length).toBeLessThanOrEqual(DISTRIBUTION_BATCH_SIZE);
    }

    const sent = fault.batchWallets.flat();
    expect(sent).toHaveLength(HOLDERS);
    expect(new Set(sent.map((w) => w.toLowerCase()))).toEqual(
      new Set(wallets.map((w) => w.toLowerCase())),
    );
  });

  it('mọi ví nhận đúng phần của mình và kỳ chuyển sang COMPLETED', async () => {
    const wallets = await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');

    const run = await distributeOk(period.id);

    expect(run.paid).toBe(HOLDERS);
    expect(run.failed).toBe(0);
    expect(run.outstanding).toBe(0);
    expect(run.period.status).toBe('COMPLETED');
    expect(run.period.completedAt).not.toBeNull();

    const balances = await paymentBalances(wallets);
    expect(balances).toEqual(wallets.map(() => SHARE_EACH));
    expect(run.dust).toBe('0');
  });

  it('lập đủ hồ sơ chờ TRƯỚC khi gửi lô đầu tiên', async () => {
    await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');

    const store = getDistributionStore();
    const original = store.createPayouts.bind(store);
    const batchCallsAtWrite: number[] = [];
    vi.spyOn(store, 'createPayouts').mockImplementation(async (arg) => {
      batchCallsAtWrite.push(fault.batchCalls);
      return original(arg);
    });

    await distributeOk(period.id);

    expect(batchCallsAtWrite.length).toBeGreaterThan(0);
    for (const calls of batchCallsAtWrite) expect(calls).toBe(0);
  });

  it('gọi lại khi đã hoàn tất thì bị từ chối, không gửi thêm lô nào', async () => {
    await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');
    await distributeOk(period.id);
    const callsAfterFirstRun = fault.batchCalls;

    const again = await distributePeriod({ chain: CHAIN, periodId: period.id });

    expect(again.ok).toBe(false);
    if (again.ok) return;
    expect(again.code).toBe('PERIOD_STATE');
    expect(fault.batchCalls).toBe(callsAfterFirstRun);
  });
});

describe('ca 7 — chạy lại chỉ chia cho ví chưa nhận', () => {
  it('lô giữa thất bại thì hai lô kia vẫn chi, kỳ ở lại DISTRIBUTING', async () => {
    const wallets = await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');

    fault.failBatch = 2;
    fault.failMode = 'receipt-failed';

    const run = await distributeOk(period.id);

    expect(run.batches).toBe(EXPECTED_BATCHES);
    expect(run.failed).toBe(DISTRIBUTION_BATCH_SIZE);
    expect(run.paid).toBe(HOLDERS - DISTRIBUTION_BATCH_SIZE);
    expect(run.outstanding).toBe(DISTRIBUTION_BATCH_SIZE);
    expect(run.period.status).toBe('DISTRIBUTING');
    expect(run.period.completedAt).toBeNull();

    const failedWallets = fault.batchWallets[1];
    const paidWallets = [...fault.batchWallets[0], ...fault.batchWallets[2]];
    expect(failedWallets).toHaveLength(DISTRIBUTION_BATCH_SIZE);
    expect(await paymentBalances(failedWallets)).toEqual(failedWallets.map(() => 0n));
    expect(await paymentBalances(paidWallets)).toEqual(paidWallets.map(() => SHARE_EACH));
    expect(new Set([...failedWallets, ...paidWallets].map((w) => w.toLowerCase()))).toEqual(
      new Set(wallets.map((w) => w.toLowerCase())),
    );
  });

  it('lần chạy thứ hai chỉ gửi ví chưa nhận, và không ai nhận hai lần', async () => {
    const wallets = await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');

    fault.failBatch = 2;
    fault.failMode = 'receipt-failed';
    await distributeOk(period.id);

    fault.failBatch = null;
    fault.failedTxHash = null;
    const callsBefore = fault.batchCalls;
    fault.batchWallets = [];

    const rerun = await distributeOk(period.id);

    expect(fault.batchCalls - callsBefore).toBe(1);
    expect(fault.batchWallets.flat()).toHaveLength(DISTRIBUTION_BATCH_SIZE);
    expect(rerun.paid).toBe(DISTRIBUTION_BATCH_SIZE);
    expect(rerun.outstanding).toBe(0);
    expect(rerun.period.status).toBe('COMPLETED');

    expect(await paymentBalances(wallets)).toEqual(wallets.map(() => SHARE_EACH));
    const rows = await payoutsByWallet(period.id);
    expect([...rows.values()].every((row) => row.status === 'PAID')).toBe(true);
    expect(rows.size).toBe(HOLDERS);
  });
});

describe('ca 8 — vai không có distribution:execute bị chặn', () => {
  it.each([['INVESTOR'], ['SELLER'], ['CONTROLLER']])(
    'vai %s bị từ chối, có bản ghi kiểm toán DENIED, không hồ sơ nào được lập',
    async (role) => {
      await seedHolder(ALICE, 100n);
      fundProfitPool(1_000_000n);
      const period = await openPeriodOk('mock:2026-Q1');

      actAs(role);
      const result = await distributePeriod({ chain: CHAIN, periodId: period.id });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.code).toBe('FORBIDDEN');

      const audit = await getStore().listAudit({ limit: 20 });
      const denied = audit.find(
        (entry) => entry.action === 'distribution:execute' && entry.outcome === 'DENIED',
      );
      expect(denied, 'phải có bản ghi DENIED để kênh (audit) thấy được').toBeDefined();
      expect(denied?.actorRole).toBe(role);

      expect(await getDistributionStore().listPayouts({ periodId: period.id })).toEqual([]);
      expect(fault.batchCalls).toBe(0);
      expect(await paymentBalances([ALICE])).toEqual([0n]);
    },
  );

  it.each([['INVESTOR'], ['SELLER'], ['CONTROLLER']])(
    'vai %s không mở được kỳ, và không tốn ảnh chụp nào',
    async (role) => {
      await seedHolder(ALICE, 100n);
      fundProfitPool(1_000_000n);

      actAs(role);
      const result = await openPeriod({ chain: CHAIN, periodKey: 'mock:2026-Q1' });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.code).toBe('FORBIDDEN');
      await expect(getLedger(CHAIN).balanceOfAt(ALICE, 1)).rejects.toThrow(/không tồn tại/i);
    },
  );

  it('vai không có quyền cũng không xem trước được', async () => {
    await seedHolder(ALICE, 100n);
    fundProfitPool(1_000_000n);
    const period = await openPeriodOk('mock:2026-Q1');

    actAs('CONTROLLER');
    const preview = await previewDistribution({ chain: CHAIN, periodId: period.id });

    expect(preview.ok).toBe(false);
    if (preview.ok) return;
    expect(preview.code).toBe('FORBIDDEN');
  });
});

describe('đột biến 1 — lô ném lỗi thì không ví nào trong lô bị đánh dấu đã nhận', () => {
  it('chưa hồ sơ nào ở PAID tại thời điểm lô đang được gửi', async () => {
    await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');

    const statusesAtSend: string[] = [];
    fault.onBatch = async (wallets) => {
      const rows = await payoutsByWallet(period.id);
      for (const wallet of wallets) {
        statusesAtSend.push(rows.get(wallet.toLowerCase())?.status ?? 'KHÔNG CÓ HỒ SƠ');
      }
    };

    await distributeOk(period.id);

    expect(statusesAtSend).toHaveLength(HOLDERS);
    expect(new Set(statusesAtSend)).toEqual(new Set(['PENDING']));
  });

  it('hồ sơ của lô lỗi ở FAILED, không phải PAID, và chưa nhận đồng nào', async () => {
    await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');

    fault.failBatch = 2;
    fault.failMode = 'throw';

    const run = await distributeOk(period.id);

    const failedWallets = fault.batchWallets[1];
    const rows = await payoutsByWallet(period.id);

    for (const wallet of failedWallets) {
      const row = rows.get(wallet.toLowerCase());
      expect(row?.status).toBe('FAILED');
      expect(row?.status).not.toBe('PAID');
    }
    expect(await paymentBalances(failedWallets)).toEqual(failedWallets.map(() => 0n));
    expect(run.failed).toBe(DISTRIBUTION_BATCH_SIZE);
    expect(run.outstanding).toBe(DISTRIBUTION_BATCH_SIZE);
  });

  it('chạy lại chia ĐÚNG phần cho những ví đó, mỗi ví một lần', async () => {
    const wallets = await seedManyHolders();
    const period = await openPeriodOk('mock:2026-Q1');

    fault.failBatch = 2;
    fault.failMode = 'throw';
    await distributeOk(period.id);

    fault.failBatch = null;
    const rerun = await distributeOk(period.id);

    expect(rerun.outstanding).toBe(0);
    expect(rerun.period.status).toBe('COMPLETED');
    expect(await paymentBalances(wallets)).toEqual(wallets.map(() => SHARE_EACH));
    expect(rerun.paidAmount).toBe((BigInt(HOLDERS) * SHARE_EACH).toString());
  });
});

describe('đột biến 2 — đổi distribution.batch_size thì số lô đổi, kết quả chia không đổi', () => {
  const ALT_BATCH_SIZE = Math.max(1, DISTRIBUTION_BATCH_SIZE - 20);
  const ALT_BATCHES = Math.ceil(HOLDERS / ALT_BATCH_SIZE);

  it('hai kích thước lô cho ra hai số lô khác nhau', () => {
    expect(ALT_BATCHES).not.toBe(EXPECTED_BATCHES);
  });

  it(`lô ${ALT_BATCH_SIZE} thì gửi ${ALT_BATCHES} lô, mỗi ví vẫn nhận đúng phần của mình`, async () => {
    const wallets = await seedManyHolders();
    await setBatchSize(ALT_BATCH_SIZE);
    const period = await openPeriodOk('mock:2026-Q1');

    const run = await distributeOk(period.id);

    expect(run.batchSize).toBe(ALT_BATCH_SIZE);
    expect(run.batches).toBe(ALT_BATCHES);
    expect(fault.batchCalls).toBe(ALT_BATCHES);
    for (const group of fault.batchWallets) {
      expect(group.length).toBeLessThanOrEqual(ALT_BATCH_SIZE);
    }

    expect(fault.batchWallets.flat()).toHaveLength(HOLDERS);
    expect(await paymentBalances(wallets)).toEqual(wallets.map(() => SHARE_EACH));
    expect(run.outstanding).toBe(0);
    expect(run.period.status).toBe('COMPLETED');
  });

  it('giá trị cấu hình vô lý bị bỏ qua, lùi về mặc định thay vì không gửi lô nào', async () => {
    await seedManyHolders();
    await setBatchSize(0);
    const period = await openPeriodOk('mock:2026-Q1');

    const run = await distributeOk(period.id);

    expect(run.batchSize).toBe(DISTRIBUTION_BATCH_SIZE);
    expect(run.batches).toBe(EXPECTED_BATCHES);
    expect(run.outstanding).toBe(0);
  });
});
