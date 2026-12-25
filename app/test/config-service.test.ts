import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONFIG_KEYS,
  WPT_ANNUAL_YIELD_PERCENT,
  WPT_ISSUE_PRICE_VND,
  WPT_REMAINING_LIFETIME_YEARS,
  WPT_TRADING_FEE_PERCENT,
} from '@/lib/config/issue-terms';
import { issuePriceConfigKey } from '@/lib/config/issue-price-key';
import { resetServerEnvCache } from '@/lib/config/env';
import { formatAmount } from '@/lib/format';
import { resetMockLedger } from '@/lib/ledger/mock.adapter';
import { getConfigStore, getStore, resetMemoryStore, resetStoreCache } from '@/lib/store';
import { settlementOrder } from './helpers/settlement-order';

const CHAIN = 'mock';

const DEFAULT_PRICE = BigInt(WPT_ISSUE_PRICE_VND);
const NEAR_PRICE = ((DEFAULT_PRICE * 12n) / 10n).toString();
const NEAR_PRICE_2 = ((DEFAULT_PRICE * 15n) / 10n).toString();
const REASON = 'điều chỉnh giá theo quyết định';

function actAs(role: string) {
  process.env.DEMO_ROLE = role;
  resetServerEnvCache();
}

async function services() {
  return import('@/lib/bank/config.service');
}

async function mockLedger() {
  const { getLedger } = await import('@/lib/ledger');
  return getLedger(CHAIN);
}

beforeEach(() => {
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

describe('ca 1 — giá trong cơ sở dữ liệu bằng giá quotePurchase trả về', () => {
  it('trạng thái khởi tạo: hai nguồn đã khớp nhau', async () => {
    const { getIssuePrice } = await services();

    const view = await getIssuePrice(CHAIN);
    const quoted = await (await mockLedger()).quotePurchase(1n);

    expect(BigInt(view.priceVnd)).toBe(quoted);
  });

  it.each([['250000'], ['1'], ['99999999999999999999999999']])(
    'đặt giá %s rồi đọc lại: cơ sở dữ liệu và ledger cùng một con số',
    async (priceVnd) => {
      const { getIssuePrice, setIssuePrice } = await services();

      const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd, confirmLargeChange: true });
      expect(result.ok, result.ok ? '' : result.error).toBe(true);

      const view = await getIssuePrice(CHAIN);
      const quoted = await (await mockLedger()).quotePurchase(1n);

      expect(view.priceVnd).toBe(priceVnd);
      expect(quoted).toBe(BigInt(priceVnd));
      expect(BigInt(view.priceVnd)).toBe(quoted);
    },
  );

  it('giá mới áp vào TIỀN THẬT BỊ TRỪ, không chỉ vào con số báo giá', async () => {
    const { setIssuePrice } = await services();
    const { seedMockLedger } = await import('@/lib/ledger/mock.adapter');
    const SPV = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';
    const INVESTOR = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

    const ledger = await mockLedger();
    await ledger.whitelist(SPV);
    await ledger.whitelist(INVESTOR);
    await ledger.mintInitialSupply(SPV, 1_000n);

    await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE_2, confirmLargeChange: true });

    const cost = 2n * BigInt(NEAR_PRICE_2);
    seedMockLedger({ paymentBalances: { [INVESTOR]: cost }, paymentAllowances: { [INVESTOR]: cost } });
    await ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 2n));

    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(2n);
  });

  it('ghi cả dòng lịch sử, giữ được giá cũ để đối soát', async () => {
    const { setIssuePrice } = await services();

    await setIssuePrice({ chain: CHAIN, priceVnd: NEAR_PRICE, reason: 'điều chỉnh đợt hai' });

    const history = await getConfigStore().listConfigHistory({ key: issuePriceConfigKey(CHAIN) });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      newValue: NEAR_PRICE,
      changedBy: 'TELLER',
      reason: expect.stringMatching(/^điều chỉnh đợt hai; tx 0x[0-9a-fA-F]+$/),
    });
    expect(history[0].oldValue).toBe(String(WPT_ISSUE_PRICE_VND));
  });

  it('đổi giá chain mock không làm đổi giá hardhat-local', async () => {
    const { getIssuePrice, setIssuePrice } = await services();
    const hardhatBefore = await getConfigStore().getConfig(issuePriceConfigKey('hardhat-local'));

    const changed = await setIssuePrice({
      chain: CHAIN,
      priceVnd: NEAR_PRICE,
      reason: 'kiểm tra tách giá theo chain',
    });

    expect(changed.ok, changed.ok ? '' : changed.error).toBe(true);
    expect((await getIssuePrice(CHAIN)).priceVnd).toBe(NEAR_PRICE);
    expect(await getConfigStore().getConfig(issuePriceConfigKey('hardhat-local'))).toEqual(hardhatBefore);
    expect(await getConfigStore().listConfigHistory({ key: issuePriceConfigKey('hardhat-local') }))
      .toEqual([]);
  });
});

describe('ca 2 — giá âm hoặc 0 bị từ chối; lệch quá ngưỡng cần xác nhận', () => {
  it.each([['0'], ['-1'], ['1.5'], ['abc'], ['']])('giá "%s" bị từ chối ở validate', async (priceVnd) => {
    const { getIssuePrice, setIssuePrice } = await services();
    const before = await getIssuePrice(CHAIN);

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('VALIDATION');
    expect((await getIssuePrice(CHAIN)).priceVnd).toBe(before.priceVnd);
    expect(await (await mockLedger()).quotePurchase(1n)).toBe(BigInt(before.priceVnd));
  });

  it('lệch quá ngưỡng mà không xác nhận thì bị từ chối, hai nguồn không đổi', async () => {
    const { getIssuePrice, setIssuePrice } = await services();
    const before = await getIssuePrice(CHAIN);
    const tenfold = (BigInt(before.priceVnd) * 10n).toString();

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: tenfold });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('VALIDATION');
    expect(result.error).toMatch(/ngưỡng|lệch quá/i);
    expect((await getIssuePrice(CHAIN)).priceVnd).toBe(before.priceVnd);
    expect(await (await mockLedger()).quotePurchase(1n)).toBe(BigInt(before.priceVnd));
  });

  it('giảm quá ngưỡng cũng bị từ chối, không chỉ tăng', async () => {
    const { getIssuePrice, setIssuePrice } = await services();
    const before = await getIssuePrice(CHAIN);
    const tenth = (BigInt(before.priceVnd) / 10n).toString();

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: tenth });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('VALIDATION');
  });

  it('lệch trong ngưỡng thì KHÔNG cần xác nhận', async () => {
    const { setIssuePrice } = await services();
    const before = BigInt((await (await services()).getIssuePrice(CHAIN)).priceVnd);

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: ((before * 3n) / 2n).toString() });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
  });

  it('có xác nhận thì mức lệch lớn được chấp nhận và áp xuống cả hai nguồn', async () => {
    const { getIssuePrice, setIssuePrice } = await services();
    const tenfold = (BigInt((await getIssuePrice(CHAIN)).priceVnd) * 10n).toString();

    const result = await setIssuePrice({
      chain: CHAIN,
      reason: REASON,
      priceVnd: tenfold,
      confirmLargeChange: true,
    });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    expect((await getIssuePrice(CHAIN)).priceVnd).toBe(tenfold);
    expect(await (await mockLedger()).quotePurchase(1n)).toBe(BigInt(tenfold));
  });
});

describe('ca 3 — lệnh đã đặt giữ nguyên số VNDB đã chốt', () => {
  it('đổi giá sau khi đặt lệnh KHÔNG làm đổi vndAmount của lệnh', async () => {
    const { setIssuePrice, getIssuePrice } = await services();
    const { placeOrder } = await import('@/lib/bank/purchase.service');
    const { getOrderStore } = await import('@/lib/store');
    const INVESTOR = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
    const SPV = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

    const priceAtOrder = BigInt((await getIssuePrice(CHAIN)).priceVnd);

    const ledger = await mockLedger();
    await ledger.whitelist(SPV);
    await ledger.whitelist(INVESTOR);
    await ledger.mintInitialSupply(SPV, 1_000n);
    const { seedMockLedger } = await import('@/lib/ledger/mock.adapter');
    const cost = 10n * priceAtOrder;
    seedMockLedger({ paymentBalances: { [INVESTOR]: cost }, paymentAllowances: { [INVESTOR]: cost } });

    actAs('INVESTOR');
    const placed = await placeOrder({
      chain: CHAIN,
      investorWallet: INVESTOR,
      wptAmount: '10',
      clientRequestId: crypto.randomUUID(),
    });
    expect(placed.ok, placed.ok ? '' : placed.error).toBe(true);
    if (!placed.ok) return;

    expect(placed.data.vndAmount).toBe((10n * priceAtOrder).toString());

    actAs('TELLER');
    const changed = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE_2 });
    expect(changed.ok, changed.ok ? '' : changed.error).toBe(true);

    const stored = await getOrderStore().findOrder(placed.data.id);
    expect(stored?.vndAmount).toBe((10n * priceAtOrder).toString());
  });
});

describe('đột biến 1 — đẩy giá xuống ledger thất bại thì cơ sở dữ liệu không đổi', () => {
  it('ledger từ chối thì giá trong cơ sở dữ liệu giữ nguyên và không có dòng lịch sử nào', async () => {
    const { getIssuePrice, setIssuePrice } = await services();
    const ledgerModule = await import('@/lib/ledger');
    const before = await getIssuePrice(CHAIN);

    const real = ledgerModule.getLedger(CHAIN);
    vi.spyOn(ledgerModule, 'getLedger').mockReturnValue({
      ...real,
      setPurchasePrice: async () => {
        throw new ledgerModule.LedgerError(CHAIN, 'setPurchasePrice', 'chuỗi từ chối đặt giá');
      },
    });

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('LEDGER');

    vi.restoreAllMocks();
    expect((await getIssuePrice(CHAIN)).priceVnd).toBe(before.priceVnd);
    expect(await getConfigStore().listConfigHistory({ key: issuePriceConfigKey(CHAIN) })).toEqual([]);
  });

  it('ghi cơ sở dữ liệu thất bại thì giá trên ledger được đẩy về giá cũ', async () => {
    const { getIssuePrice, setIssuePrice } = await services();
    const before = await getIssuePrice(CHAIN);

    vi.spyOn(getConfigStore(), 'setConfig').mockRejectedValue(new Error('mất kết nối cơ sở dữ liệu'));

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/hoàn nguyên/i);

    vi.restoreAllMocks();
    expect(await (await mockLedger()).quotePurchase(1n)).toBe(BigInt(before.priceVnd));
    expect((await getIssuePrice(CHAIN)).priceVnd).toBe(before.priceVnd);
  });
});

describe('đột biến 2 — hai lớp quyền, tắt lớp nào cũng bị chặn', () => {
  it('TELLER có treasury:manage và isConfig nên đổi được', async () => {
    const { can } = await import('@/lib/rbac');
    const { isConfigRole } = await import('@/lib/rbac/config-role');
    const { setIssuePrice } = await services();

    expect(can('TELLER', 'treasury:manage')).toBe(true);
    expect(isConfigRole('TELLER')).toBe(true);

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });
    expect(result.ok, result.ok ? '' : result.error).toBe(true);
  });

  it('tắt isConfig thì TỪ CHỐI dù vai vẫn có treasury:manage', async () => {
    const { CONFIG_ROLES, isConfigRole } = await import('@/lib/rbac/config-role');
    const { can } = await import('@/lib/rbac');
    const { getIssuePrice, setIssuePrice } = await services();
    const before = await getIssuePrice(CHAIN);

    CONFIG_ROLES.TELLER = false;
    try {
      expect(isConfigRole('TELLER')).toBe(false);
      expect(can('TELLER', 'treasury:manage')).toBe(true);

      const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.code).toBe('FORBIDDEN');
      expect(result.error).toMatch(/isConfig/);

      expect((await getIssuePrice(CHAIN)).priceVnd).toBe(before.priceVnd);
      expect(await (await mockLedger()).quotePurchase(1n)).toBe(BigInt(before.priceVnd));
    } finally {
      CONFIG_ROLES.TELLER = true;
    }
  });

  it.each([['INVESTOR'], ['SELLER'], ['CONTROLLER']])(
    'vai %s bị từ chối và lần bị chặn được ghi vào sổ kiểm toán',
    async (role) => {
      const { setIssuePrice } = await services();
      actAs(role);

      const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.code).toBe('FORBIDDEN');

      const audit = await getStore().listAudit({ limit: 10 });
      const denied = audit.find(
        (entry) => entry.action === 'treasury:manage' && entry.outcome === 'DENIED',
      );
      expect(denied, 'phải có bản ghi DENIED để kênh (audit) thấy được').toBeDefined();
      expect(denied?.actorRole).toBe(role);
    },
  );

  it('lần đổi giá thành công được ghi vào sổ kiểm toán kèm giá cũ và giá mới', async () => {
    const { setIssuePrice } = await services();

    await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

    const audit = await getStore().listAudit({ limit: 10 });
    const success = audit.find(
      (entry) => entry.action === 'treasury:manage' && entry.outcome === 'SUCCESS',
    );
    expect(success?.detail).toContain(formatAmount(NEAR_PRICE));
    expect(success?.detail).toContain(formatAmount(WPT_ISSUE_PRICE_VND));
  });
});

describe('ledger mô phỏng nạp giá từ cấu hình', () => {
  it('mất state của mock nhưng giá vẫn theo cấu hình đã lưu', async () => {
    const { setIssuePrice, getIssuePrice } = await services();

    await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE_2 });

    resetMockLedger();

    expect(await (await mockLedger()).quotePurchase(1n)).toBe(BigInt(NEAR_PRICE_2));
    expect((await getIssuePrice(CHAIN)).priceVnd).toBe(NEAR_PRICE_2);
  });

  it('trạng thái khởi tạo: có dòng cấu hình, giá bằng mặc định trong mã', async () => {
    const { getIssuePrice } = await services();

    const view = await getIssuePrice(CHAIN);
    expect(view.configured).toBe(true);
    expect(view.priceVnd).toBe(String(WPT_ISSUE_PRICE_VND));
    expect(await (await mockLedger()).quotePurchase(1n)).toBe(BigInt(WPT_ISSUE_PRICE_VND));
  });

  it('bảng trống thì lùi về mặc định trong mã, cờ configured tắt', async () => {
    const { getIssuePrice } = await services();
    vi.spyOn(getConfigStore(), 'getConfig').mockResolvedValue(null);

    const view = await getIssuePrice(CHAIN);

    expect(view.configured).toBe(false);
    expect(view.priceVnd).toBe(String(WPT_ISSUE_PRICE_VND));
    expect(view.updatedBy).toBeNull();
    expect(view.updatedAt).toBeNull();
  });
});

describe('FE-24 — ba điều khoản token đọc từ một nguồn cấu hình', () => {
  it('dữ liệu khởi tạo khớp các mặc định đã chốt', async () => {
    const { readTokenTerms } = await import('@/lib/store/config-values');

    await expect(readTokenTerms()).resolves.toEqual({
      remainingLifetimeYears: WPT_REMAINING_LIFETIME_YEARS,
      annualYieldPercent: WPT_ANNUAL_YIELD_PERCENT,
      tradingFeePercent: WPT_TRADING_FEE_PERCENT,
    });
  });

  it('đổi ba khóa cấu hình thì lần đọc tiếp theo nhận đủ ba giá trị mới', async () => {
    const store = getConfigStore();
    await Promise.all([
      store.setConfig({
        key: CONFIG_KEYS.remainingLifetimeYears,
        value: '9',
        type: 'number',
        changedBy: 'TELLER',
      }),
      store.setConfig({
        key: CONFIG_KEYS.annualYieldPercent,
        value: '7.25',
        type: 'number',
        changedBy: 'TELLER',
      }),
      store.setConfig({
        key: CONFIG_KEYS.tradingFeePercent,
        value: '0.75',
        type: 'number',
        changedBy: 'TELLER',
      }),
    ]);

    const { readTokenTerms } = await import('@/lib/store/config-values');
    await expect(readTokenTerms()).resolves.toEqual({
      remainingLifetimeYears: 9,
      annualYieldPercent: 7.25,
      tradingFeePercent: 0.75,
    });
  });

  it('một giá trị hỏng chỉ lùi riêng chỉ tiêu đó về mặc định', async () => {
    const store = getConfigStore();
    await store.setConfig({
      key: CONFIG_KEYS.remainingLifetimeYears,
      value: '0',
      type: 'number',
      changedBy: 'TELLER',
    });
    await store.setConfig({
      key: CONFIG_KEYS.annualYieldPercent,
      value: '6.4',
      type: 'number',
      changedBy: 'TELLER',
    });

    const { readTokenTerms } = await import('@/lib/store/config-values');
    await expect(readTokenTerms()).resolves.toMatchObject({
      remainingLifetimeYears: WPT_REMAINING_LIFETIME_YEARS,
      annualYieldPercent: 6.4,
    });
  });
});

async function ledgerWithReceipt(status: 'PENDING' | 'FAILED' | 'CONFIRMED') {
  const ledgerModule = await import('@/lib/ledger');
  const real = ledgerModule.getLedger(CHAIN);
  const sent = { count: 0 };
  vi.spyOn(ledgerModule, 'getLedger').mockReturnValue({
    ...real,
    setPurchasePrice: async (price: bigint) => {
      sent.count += 1;
      return real.setPurchasePrice(price);
    },
    waitReceipt: async (txHash: string) =>
      status === 'FAILED'
        ? { txHash, status, reason: 'PRICE_ROLE bị thu hồi' }
        : { txHash, status },
  });
  return sent;
}

const configuredRow = async () => getConfigStore().getConfig(issuePriceConfigKey(CHAIN));
const configuredValue = async () => (await configuredRow())?.value ?? null;
const FE07_INVESTOR = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const priceHistory = async () => getConfigStore().listConfigHistory({ key: issuePriceConfigKey(CHAIN) });
const treasuryAudit = async () =>
  (await getStore().listAudit({ limit: 50 })).filter((entry) => entry.action === 'treasury:manage');

describe('FE-07: đổi giá chỉ ghi database sau khi chuỗi xác nhận', () => {
  it('ca 1: biên nhận PENDING: database và lịch sử không đổi, sổ FAILURE, lỗi không nói "thành công"', async () => {
    const { setIssuePrice } = await services();
    const before = await configuredValue();
    await ledgerWithReceipt('PENDING');

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('LEDGER');
    expect(result.error).toMatch(/đã gửi nhưng chưa có xác nhận/);
    expect(result.error).not.toMatch(/thành công/i);
    expect(await configuredValue()).toBe(before);
    expect(await priceHistory()).toEqual([]);
    const failure = (await treasuryAudit()).find((entry) => entry.outcome === 'FAILURE');
    expect(failure?.detail).toMatch(/đã gửi, chưa có xác nhận; tx 0x/);
    expect((await treasuryAudit()).some((entry) => entry.outcome === 'SUCCESS')).toBe(false);
  });

  it('ca 2: biên nhận FAILED: database không đổi, trả LEDGER kèm lý do của chuỗi', async () => {
    const { setIssuePrice } = await services();
    const before = await configuredValue();
    await ledgerWithReceipt('FAILED');

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('LEDGER');
    expect(result.error).toMatch(/PRICE_ROLE bị thu hồi/);
    expect(await configuredValue()).toBe(before);
    expect(await priceHistory()).toEqual([]);
  });

  it('ca 3: CONFIRMED: database đổi, đúng một dòng lịch sử mang mã giao dịch', async () => {
    const { setIssuePrice } = await services();
    await ledgerWithReceipt('CONFIRMED');

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    if (!result.ok) return;
    expect(await configuredValue()).toBe(NEAR_PRICE);
    const history = await priceHistory();
    expect(history).toHaveLength(1);
    expect(history[0].reason).toBe(`${REASON}; tx ${result.data.txHash}`);
  });

  it('ca 4: còn lệnh PLACED, CHECKING hoặc EXECUTING trên chain thì chặn TRƯỚC khi gửi; lệnh chain khác không chặn', async () => {
    const { setIssuePrice } = await services();
    const before = await configuredValue();
    const { getOrderStore } = await import('@/lib/store');
    const sent = await ledgerWithReceipt('CONFIRMED');
    const order = (chain: 'mock' | 'hardhat-local', status: 'PLACED' | 'CHECKING' | 'EXECUTING') =>
      getOrderStore().createOrder({
        chain,
        investorWallet: FE07_INVESTOR,
        clientRequestId: crypto.randomUUID(),
        side: 'BUY',
        status,
        wptAmount: '1',
        vndAmount: DEFAULT_PRICE.toString(),
        actorRole: 'INVESTOR',
      });

    await order('hardhat-local', 'EXECUTING');
    for (const status of ['PLACED', 'CHECKING', 'EXECUTING'] as const) {
      const placed = await order(CHAIN, status);
      const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe('REQUEST_STATE');
        expect(result.error).toMatch(/còn 1 lệnh đang xử lý/);
        expect(result.error).toMatch(/\/transactions/);
      }
      expect(sent.count, `${status}: không được gửi setPurchasePrice`).toBe(0);
      await getOrderStore().transitionOrder({ id: placed.id, from: [status], to: status === 'EXECUTING' ? 'FAILED' : 'REJECTED', reason: 'dọn ca 4' });
    }
    expect(await configuredValue()).toBe(before);

    const allowed = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });
    expect(allowed.ok, allowed.ok ? '' : allowed.error).toBe(true);
    expect(sent.count).toBe(1);
  });

  it('ca 5: thiếu lý do hoặc lý do dưới 5 ký tự: VALIDATION, không gửi gì', async () => {
    const { setIssuePrice } = await services();
    const before = await configuredValue();
    const sent = await ledgerWithReceipt('CONFIRMED');

    for (const reason of [undefined, '', '  ', 'abcd']) {
      const result = await setIssuePrice({ chain: CHAIN, reason, priceVnd: NEAR_PRICE });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe('VALIDATION');
        expect(result.fieldErrors?.reason?.length).toBeGreaterThan(0);
      }
    }
    expect(sent.count).toBe(0);
    expect(await configuredValue()).toBe(before);
  });

  it('ca 6: Kiểm soát viên gọi đổi giá: bị chặn, sổ ghi DENIED, không gửi gì (giữ hành vi cũ)', async () => {
    const { setIssuePrice } = await services();
    const sent = await ledgerWithReceipt('CONFIRMED');
    actAs('CONTROLLER');

    const result = await setIssuePrice({ chain: CHAIN, reason: REASON, priceVnd: NEAR_PRICE });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('FORBIDDEN');
    const denied = (await treasuryAudit()).find((entry) => entry.outcome === 'DENIED');
    expect(denied?.actorRole).toBe('CONTROLLER');
    expect(sent.count).toBe(0);
  });
});
