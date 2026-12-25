import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WPT_TOKEN_SYMBOL, WPT_TOTAL_SUPPLY } from '@/lib/config/issue-terms';
import { resetServerEnvCache } from '@/lib/config/env';
import { resetMockLedger } from '@/lib/ledger/mock.adapter';
import { SEED_PROJECT_CHAINS } from '@/lib/store/seed-data';
import { getProjectStore, getStore, resetMemoryStore, resetStoreCache } from '@/lib/store';
import { MOCK_VAULT_ADDRESS } from '@bidv/shared';

const CHAIN = 'mock';
const SPV = MOCK_VAULT_ADDRESS;
const INVESTOR = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

function actAs(role: string) {
  process.env.DEMO_ROLE = role;
  resetServerEnvCache();
}

async function services() {
  return import('@/lib/bank/issuance.service');
}

async function mockLedger() {
  const { getLedger } = await import('@/lib/ledger');
  return getLedger(CHAIN);
}

async function whitelistSpv() {
  await (await mockLedger()).whitelist(SPV);
}

beforeEach(() => {
  resetMockLedger();
  resetMemoryStore();
  resetStoreCache();
  process.env.USE_MOCK_DB = 'true';
  process.env.ENABLE_DEMO_TOKEN_MINT = 'true';
  actAs('TELLER');
});

it('chuỗi dùng trong tệp này được nạp sẵn dự án, nên các ca dưới không phải tự dựng', () => {
  expect(SEED_PROJECT_CHAINS).toContain(CHAIN);
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.DEMO_ROLE;
  delete process.env.USE_MOCK_DB;
  delete process.env.ENABLE_DEMO_TOKEN_MINT;
  resetServerEnvCache();
  resetStoreCache();
});

describe('ca 4 — phát hành đúng tổng cung lấy từ bảng dự án', () => {
  it('phát hành đúng con số trong Project, không phải con số nào truyền vào', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const result = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    if (!result.ok) return;

    expect(result.data.amount).toBe(String(WPT_TOTAL_SUPPLY));
    expect(result.data.totalSupplyOnChain).toBe(String(WPT_TOTAL_SUPPLY));
    expect(await (await mockLedger()).balanceOf(SPV)).toBe(BigInt(WPT_TOTAL_SUPPLY));
  });

  it('trần lấy từ bảng dự án: totalSupply truyền vào bị BỎ QUA, amount vượt trần bị chặn', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const over = await issueInitialSupply({
      chain: CHAIN,
      spvWallet: SPV,
      amount: String(BigInt(WPT_TOTAL_SUPPLY) + 1n),
      totalSupply: String(BigInt(WPT_TOTAL_SUPPLY) * 2n),
    });

    expect(over.ok).toBe(false);
    if (over.ok) return;
    expect(over.code).toBe('ISSUANCE_CAP');
    expect((await (await mockLedger()).tokenInfo()).totalSupply).toBe(0n);
  });

  it('đổi tổng cung trong bảng dự án thì phát hành theo con số mới', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const other = await getProjectStore().createProject({
      tokenSymbol: 'WPT2',
      name: 'Dự án điện gió thứ hai',
      totalSupply: '777',
      chain: CHAIN,
    });

    const result = await issueInitialSupply({
      chain: CHAIN,
      spvWallet: SPV,
      tokenSymbol: other.tokenSymbol,
    });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    if (!result.ok) return;
    expect(result.data.amount).toBe('777');
  });

  it('ghi mốc phát hành vào bảng dự án và đổi trạng thái sang ISSUED', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const before = await getProjectStore().findProject({
      tokenSymbol: WPT_TOKEN_SYMBOL,
      chain: CHAIN,
    });
    expect(before?.issuedAt).toBeNull();
    expect(before?.status).toBe('DRAFT');

    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

    const after = await getProjectStore().findProject({
      tokenSymbol: WPT_TOKEN_SYMBOL,
      chain: CHAIN,
    });
    expect(after?.issuedAt).not.toBeNull();
    expect(after?.status).toBe('ISSUED');
  });

  it('lưu giao dịch vào sổ với đúng nghiệp vụ và số lượng', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const result = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });
    expect(result.ok).toBe(true);

    const txns = await getStore().listTxns({ chain: CHAIN });
    const issued = txns.find((txn) => txn.operation === 'mintInitialSupply');
    expect(issued).toBeDefined();
    expect(issued?.amount).toBe(String(WPT_TOTAL_SUPPLY));
    expect(issued?.toWallet).toBe(SPV);
    expect(issued?.status).toBe('CONFIRMED');
  });
});

describe('ca 4 — đã chạm trần thì lần sau bị từ chối', () => {
  it('lần hai bị từ chối và KHÔNG làm phình tổng cung', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const first = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });
    expect(first.ok).toBe(true);

    const second = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.code).toBe('ISSUANCE_CAP');

    const info = await (await mockLedger()).tokenInfo();
    expect(info.totalSupply).toBe(BigInt(WPT_TOTAL_SUPPLY));
    expect(await (await mockLedger()).balanceOf(SPV)).toBe(BigInt(WPT_TOTAL_SUPPLY));
  });

  it('lần hai KHÔNG gửi giao dịch nào, nên sổ giao dịch chỉ có một dòng phát hành', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });
    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

    const txns = await getStore().listTxns({ chain: CHAIN });
    expect(txns.filter((txn) => txn.operation === 'mintInitialSupply')).toHaveLength(1);
  });

  it('lần hai KHÔNG đổi mốc phát hành đã ghi', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const first = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

    const project = await getProjectStore().findProject({
      tokenSymbol: WPT_TOKEN_SYMBOL,
      chain: CHAIN,
    });
    expect(project?.issuedAt).toBe(first.data.issuedAt);
  });

  it('chuỗi đã phát hành mà DB chưa có mốc thì đối soát rồi dùng mint, không mintInitialSupply', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    await (await mockLedger()).mintInitialSupply(SPV, 500n);

    const result = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '100' });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    expect((await (await mockLedger()).tokenInfo()).totalSupply).toBe(600n);
    const txns = await getStore().listTxns({ chain: CHAIN });
    expect(txns.map((txn) => txn.operation)).toEqual(['mint']);
    const audit = await getStore().listAudit({ limit: 20 });
    expect(audit.filter((entry) => entry.detail?.includes('Đối soát mốc phát hành từ chuỗi')))
      .toHaveLength(1);
  });

  it('lần sau không ghi thêm dòng đối soát', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();
    await (await mockLedger()).mintInitialSupply(SPV, 500n);

    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '100' });
    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '50' });

    const audit = await getStore().listAudit({ limit: 20 });
    expect(audit.filter((entry) => entry.detail?.includes('Đối soát mốc phát hành từ chuỗi')))
      .toHaveLength(1);
    expect((await (await mockLedger()).tokenInfo()).totalSupply).toBe(650n);
  });

  it('chuỗi chưa phát hành vẫn đi qua mintInitialSupply như cũ', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const result = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '100' });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    const txns = await getStore().listTxns({ chain: CHAIN });
    expect(txns.map((txn) => txn.operation)).toEqual(['mintInitialSupply']);
    const audit = await getStore().listAudit({ limit: 20 });
    expect(audit.some((entry) => entry.detail?.includes('Đối soát mốc phát hành từ chuỗi')))
      .toBe(false);
  });
});

describe('ca 7 — phát hành nhiều lần theo trần còn lại', () => {
  const CAP = BigInt(WPT_TOTAL_SUPPLY);
  const QUARTER = CAP / 4n;

  it('bốn lần một phần tư thì chạm đúng trần; lần thứ năm dù chỉ 1 token cũng bị chặn', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    for (let round = 1n; round <= 4n; round += 1n) {
      const result = await issueInitialSupply({
        chain: CHAIN,
        spvWallet: SPV,
        amount: String(QUARTER),
      });
      expect(result.ok, result.ok ? '' : result.error).toBe(true);
      if (!result.ok) return;
      expect(result.data.totalSupplyOnChain).toBe(String(QUARTER * round));
      expect(result.data.remainingCap).toBe(String(CAP - QUARTER * round));
    }

    const over = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '1' });
    expect(over.ok).toBe(false);
    if (over.ok) return;
    expect(over.code).toBe('ISSUANCE_CAP');
    expect((await (await mockLedger()).tokenInfo()).totalSupply).toBe(CAP);
  });

  it('lần vượt trần còn lại bị chặn TRƯỚC khi gửi giao dịch, sổ giao dịch không thêm dòng', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: String(CAP - 10n) });
    const over = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '11' });

    expect(over.ok).toBe(false);
    const txns = await getStore().listTxns({ chain: CHAIN });
    expect(txns.filter((txn) => txn.operation === 'mint')).toHaveLength(0);
    expect((await (await mockLedger()).tokenInfo()).totalSupply).toBe(CAP - 10n);
  });

  it('lần đầu qua mintInitialSupply, các lần sau qua mint — và mốc phát hành là mốc lần đầu', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const first = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '100' });
    const second = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '200' });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;

    const operations = (await getStore().listTxns({ chain: CHAIN }))
      .map((txn) => txn.operation)
      .filter((op) => op === 'mint' || op === 'mintInitialSupply')
      .sort();
    expect(operations).toEqual(['mint', 'mintInitialSupply']);
    expect(second.data.issuedAt).toBe(first.data.issuedAt);
  });

  it('các lần sau chỉ vào đúng ví SPV chuỗi đã ghi', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();
    await (await mockLedger()).whitelist(INVESTOR);

    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV, amount: '100' });
    const elsewhere = await issueInitialSupply({ chain: CHAIN, spvWallet: INVESTOR, amount: '1' });

    expect(elsewhere.ok).toBe(false);
    if (elsewhere.ok) return;
    expect(elsewhere.code).toBe('VALIDATION');
    expect(await (await mockLedger()).balanceOf(INVESTOR)).toBe(0n);
  });
});

describe('ca 4 — điều kiện biên', () => {
  it('chưa có dự án trên chain đang chọn thì từ chối, không phát hành bừa', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const result = await issueInitialSupply({
      chain: CHAIN,
      spvWallet: SPV,
      tokenSymbol: 'KHONGCO',
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('VALIDATION');
    expect((await (await mockLedger()).tokenInfo()).totalSupply).toBe(0n);
  });

  it('ví SPV bị ledger từ chối thì bảng dự án KHÔNG bị đánh dấu đã phát hành', async () => {
    const { issueInitialSupply } = await services();
    await (await mockLedger()).freeze(SPV, true);

    const result = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('LEDGER');

    const project = await getProjectStore().findProject({
      tokenSymbol: WPT_TOKEN_SYMBOL,
      chain: CHAIN,
    });
    expect(project?.issuedAt).toBeNull();
    expect(project?.status).toBe('DRAFT');
  });

  it('ví SPV sai định dạng bị chặn ở validate, không đi tới chuỗi', async () => {
    const { issueInitialSupply } = await services();

    const result = await issueInitialSupply({ chain: CHAIN, spvWallet: 'khong-phai-vi' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('VALIDATION');
    expect((await (await mockLedger()).tokenInfo()).totalSupply).toBe(0n);
  });

  it.each([['INVESTOR'], ['SELLER'], ['CONTROLLER']])(
    'vai %s không phát hành được, và lần bị chặn được ghi vào sổ kiểm toán',
    async (role) => {
      const { issueInitialSupply } = await services();
      await whitelistSpv();
      actAs(role);

      const result = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.code).toBe('FORBIDDEN');
      expect((await (await mockLedger()).tokenInfo()).totalSupply).toBe(0n);

      const audit = await getStore().listAudit({ limit: 10 });
      const denied = audit.find(
        (entry) => entry.action === 'demo:mint-token' && entry.outcome === 'DENIED',
      );
      expect(denied?.actorRole).toBe(role);
    },
  );
});

describe('trạng thái phát hành: con số dự kiến đứng cạnh con số thật', () => {
  it('chưa phát hành: dự kiến có số, trên chuỗi là 0, mốc phát hành rỗng', async () => {
    const { getIssuanceStatus } = await services();

    const result = await getIssuanceStatus({ chain: CHAIN });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    if (!result.ok) return;
    expect(result.data.plannedTotalSupply).toBe(String(WPT_TOTAL_SUPPLY));
    expect(result.data.totalSupplyOnChain).toBe('0');
    expect(result.data.remainingCap).toBe(String(WPT_TOTAL_SUPPLY));
    expect(result.data.issuedAt).toBeNull();
    expect(result.data.spvWallet).toBeNull();
  });

  it('đã phát hành: hai con số bằng nhau và có ví SPV', async () => {
    const { getIssuanceStatus, issueInitialSupply } = await services();
    await whitelistSpv();
    await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

    const result = await getIssuanceStatus({ chain: CHAIN });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.totalSupplyOnChain).toBe(result.data.plannedTotalSupply);
    expect(result.data.remainingCap).toBe('0');
    expect(result.data.issuedAt).not.toBeNull();
    expect(result.data.spvWallet?.toLowerCase()).toBe(SPV.toLowerCase());
  });
});

describe('mintToInvestorDirect — đường dữ liệu thử (trước FE-22 gọi là đường nền cho bản trình diễn)', () => {
  it('vẫn mint thẳng cho ví đã whitelist như trước khi đổi tên', async () => {
    process.env.SERVER_SIGNER_PRIVATE_KEY = `0x${'1'.repeat(64)}`;
    resetServerEnvCache();
    const { resetSignerCache } = await import('@/lib/signer');
    resetSignerCache();

    try {
      const { mintToInvestorDirect } = await import('@/lib/bank/mint.service');
      const ledger = await mockLedger();
      await ledger.whitelist(INVESTOR);

      const result = await mintToInvestorDirect({
        chain: CHAIN,
        wallet: INVESTOR,
        amount: '250',
      });

      expect(result.ok, result.ok ? '' : result.error).toBe(true);
      if (!result.ok) return;
      expect(result.data.balanceAfter).toBe('250');
    } finally {
      delete process.env.SERVER_SIGNER_PRIVATE_KEY;
      resetServerEnvCache();
      resetSignerCache();
    }
  });

  it('phát hành nguồn cung không cần khoá ký trên mock, actorAddress là nhãn mô phỏng', async () => {
    const { issueInitialSupply } = await services();
    await whitelistSpv();

    const result = await issueInitialSupply({ chain: CHAIN, spvWallet: SPV });

    expect(result.ok, result.ok ? '' : result.error).toBe(true);
    const txns = await getStore().listTxns({ chain: CHAIN });
    const issued = txns.find((txn) => txn.operation === 'mintInitialSupply');
    expect(issued?.actorAddress).toBe('0x0000000000000000000000000000000000000001');
  });

  it('`mintTokens` không còn là một export — tên cũ đã được đổi hẳn', async () => {
    const mintService = await import('@/lib/bank/mint.service');

    expect('mintToInvestorDirect' in mintService).toBe(true);
    expect('mintTokens' in mintService).toBe(false);
  });
});
