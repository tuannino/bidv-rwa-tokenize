import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContractFunctionRevertedError, encodeErrorResult, keccak256, toHex } from 'viem';
import { getContractAddress, vndTokenAbi } from '@bidv/shared';
import { WPT_ISSUE_PRICE_VND } from '@/lib/config/issue-terms';
import { createEvmLedger } from '@/lib/ledger/evm.adapter';
import { LedgerError, LedgerNotImplementedError } from '@/lib/ledger/ledger.port';
import { createStellarLedger } from '@/lib/ledger/stellar.adapter';
import { createMockLedger, resetMockLedger, seedMockLedger } from '@/lib/ledger/mock.adapter';
import { InvalidAddressError } from '@/lib/ledger/address';
import { settlementOrder } from './helpers/settlement-order';

const simulateContract = vi.fn();
vi.mock('viem', async (importOriginal) => ({
  ...(await importOriginal<typeof import('viem')>()),
  createPublicClient: () => ({ simulateContract }),
  createWalletClient: () => ({ writeContract: vi.fn() }),
}));

const INVESTOR = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const OTHER = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const RECOVERY = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

describe('mock ledger', () => {
  beforeEach(() => resetMockLedger());

  it('mint cho ví đã whitelist làm tăng số dư và tổng cung', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);

    const result = await ledger.mint(INVESTOR, 100n);
    expect(result.status).toBe('CONFIRMED');
    expect(await ledger.balanceOf(INVESTOR)).toBe(100n);
    expect((await ledger.tokenInfo()).totalSupply).toBe(100n);
  });

  it('CHẶN mint cho ví chưa whitelist (giống require "phat hanh cho vi chua KYC")', async () => {
    const ledger = createMockLedger();
    await expect(ledger.mint(INVESTOR, 100n)).rejects.toThrow(LedgerError);
    expect(await ledger.balanceOf(INVESTOR)).toBe(0n);
  });

  it('CHẶN mint số lượng <= 0', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await expect(ledger.mint(INVESTOR, 0n)).rejects.toThrow(/lớn hơn 0/);
    await expect(ledger.mint(INVESTOR, -5n)).rejects.toThrow(/lớn hơn 0/);
  });

  it('CHẶN mint cho ví bị đóng băng', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.freeze(INVESTOR, true);
    await expect(ledger.mint(INVESTOR, 10n)).rejects.toThrow(/đóng băng/);
  });

  it('transfer đòi cả hai đầu đã whitelist và không bị băng', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.mint(INVESTOR, 50n);

    await expect(ledger.transfer(INVESTOR, OTHER, 10n)).rejects.toThrow(/chưa KYC/);

    await ledger.whitelist(OTHER);
    await ledger.transfer(INVESTOR, OTHER, 10n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(40n);
    expect(await ledger.balanceOf(OTHER)).toBe(10n);

    await ledger.freeze(OTHER, true);
    await expect(ledger.transfer(INVESTOR, OTHER, 5n)).rejects.toThrow(/đóng băng/);
  });

  it('forcedTransfer bỏ qua trạng thái băng của bên gửi nhưng bên nhận vẫn phải KYC', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.mint(INVESTOR, 30n);
    await ledger.freeze(INVESTOR, true);

    await expect(ledger.forcedTransfer(INVESTOR, RECOVERY, 30n)).rejects.toThrow(/chưa KYC/);

    await ledger.whitelist(RECOVERY);
    await ledger.forcedTransfer(INVESTOR, RECOVERY, 30n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.balanceOf(RECOVERY)).toBe(30n);
  });

  it('không đốt quá số dư', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.mint(INVESTOR, 10n);
    await expect(ledger.burn(INVESTOR, 11n)).rejects.toThrow(/không đủ/);
  });

  it('địa chỉ sai định dạng bị chặn ngay, không âm thầm tạo ví mới', async () => {
    const ledger = createMockLedger();
    await expect(ledger.balanceOf('khong-phai-vi')).rejects.toThrow(InvalidAddressError);
    await expect(ledger.whitelist('0x123')).rejects.toThrow(InvalidAddressError);
  });

  it('địa chỉ khác hoa/thường vẫn là cùng một ví', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR.toLowerCase());
    await ledger.mint(INVESTOR.toUpperCase().replace('0X', '0x'), 7n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(7n);
  });
});

describe('chuẩn hoá địa chỉ theo EIP-55', () => {
  beforeEach(() => resetMockLedger());

  it('nhận dạng toàn chữ thường và toàn chữ HOA (không mang checksum)', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR.toLowerCase());
    await ledger.mint(`0x${INVESTOR.slice(2).toUpperCase()}`, 7n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(7n);
  });

  it('từ chối địa chỉ hoa-thường lẫn lộn có checksum sai (bắt lỗi gõ/copy)', async () => {
    const ledger = createMockLedger();
    const broken = `0x70997970c51812DC3A010C7d01b50e0d17dc79C8`;
    await expect(ledger.whitelist(broken)).rejects.toThrow(/Checksum EIP-55/);
  });
});

const SPV = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';
const PRICE = BigInt(WPT_ISSUE_PRICE_VND);

async function issuedLedger(supply = 1_000n) {
  const ledger = createMockLedger();
  await ledger.whitelist(SPV);
  await ledger.whitelist(INVESTOR);
  await ledger.mintInitialSupply(SPV, supply);
  return ledger;
}

describe('R1 — phát hành một lần vào ví thanh toán SPV', () => {
  beforeEach(() => resetMockLedger());

  it('phát hành toàn bộ nguồn cung vào ví SPV và ghi nhận đã phát hành', async () => {
    const ledger = createMockLedger();
    expect(await ledger.isInitialSupplyMinted()).toBe(false);

    await ledger.whitelist(SPV);
    await ledger.mintInitialSupply(SPV, 1_000n);

    expect(await ledger.isInitialSupplyMinted()).toBe(true);
    expect(await ledger.balanceOf(SPV)).toBe(1_000n);
    expect((await ledger.tokenInfo()).totalSupply).toBe(1_000n);
  });

  it('CHẶN phát hành lần hai và không làm phình tổng cung', async () => {
    const ledger = await issuedLedger(1_000n);

    await expect(ledger.mintInitialSupply(SPV, 1n)).rejects.toThrow(/đã được phát hành/);
    expect((await ledger.tokenInfo()).totalSupply).toBe(1_000n);
    expect(await ledger.balanceOf(SPV)).toBe(1_000n);
  });

  it('CHẶN phát hành số lượng <= 0 và không đánh dấu đã phát hành', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(SPV);

    await expect(ledger.mintInitialSupply(SPV, 0n)).rejects.toThrow(/lớn hơn 0/);
    await expect(ledger.mintInitialSupply(SPV, -1n)).rejects.toThrow(/lớn hơn 0/);
    expect(await ledger.isInitialSupplyMinted()).toBe(false);
  });

  it('CHẶN phát hành vào ví chưa KYC', async () => {
    const ledger = createMockLedger();
    await expect(ledger.mintInitialSupply(SPV, 1_000n)).rejects.toThrow(/chưa KYC/);
    expect(await ledger.isInitialSupplyMinted()).toBe(false);
  });

  it('spvWallet trả null khi chưa phát hành, trả đúng ví sau khi phát hành', async () => {
    const ledger = createMockLedger();
    expect(await ledger.spvWallet()).toBeNull();

    await ledger.whitelist(SPV);
    await ledger.mintInitialSupply(SPV, 1_000n);

    expect(await ledger.spvWallet()).toBe(SPV);
    expect(await ledger.balanceOf((await ledger.spvWallet()) as string)).toBe(1_000n);
  });
});

describe('R2 — khớp lệnh mua', () => {
  beforeEach(() => resetMockLedger());

  it('báo giá chỉ nhân số lượng với giá bán, không gọi nguồn tỷ giá nào', async () => {
    const ledger = createMockLedger();
    expect(await ledger.quotePurchase(1n)).toBe(PRICE);
    expect(await ledger.quotePurchase(7n)).toBe(7n * PRICE);
    await expect(ledger.quotePurchase(0n)).rejects.toThrow(/lớn hơn 0/);
  });

  it('đặt giá xong thì báo giá đổi theo ngay, không cần dựng lại ledger', async () => {
    const ledger = createMockLedger();
    const newPrice = PRICE * 3n;

    await ledger.setPurchasePrice(newPrice);

    expect(await ledger.quotePurchase(1n)).toBe(newPrice);
    expect(await ledger.quotePurchase(4n)).toBe(4n * newPrice);
  });

  it('đặt giá xong thì khớp lệnh trừ tiền theo giá mới', async () => {
    const ledger = await issuedLedger(1_000n);
    const newPrice = 250_000n;
    await ledger.setPurchasePrice(newPrice);

    const cost = 2n * newPrice;
    seedMockLedger({
      paymentBalances: { [INVESTOR]: cost },
      paymentAllowances: { [INVESTOR]: cost },
    });

    await ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 2n));

    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.paymentBalanceOf(SPV)).toBe(cost);
    expect(await ledger.balanceOf(INVESTOR)).toBe(2n);
  });

  it.each([[0n], [-1n]])('CHẶN đặt giá %s và giữ nguyên giá cũ', async (bad) => {
    const ledger = createMockLedger();

    await expect(ledger.setPurchasePrice(bad)).rejects.toThrow(/lớn hơn 0/);
    expect(await ledger.quotePurchase(1n)).toBe(PRICE);
  });

  it('đặt giá bán KHÔNG làm đổi giá NAV', async () => {
    const ledger = createMockLedger();
    const navBefore = await ledger.navRate();

    await ledger.setPurchasePrice(PRICE * 5n);

    expect(await ledger.navRate()).toBe(navBefore);
  });

  it('khớp lệnh chuyển VNDB và WPT trong cùng một lần gọi', async () => {
    const ledger = await issuedLedger(1_000n);
    const cost = 10n * PRICE;
    seedMockLedger({
      paymentBalances: { [INVESTOR]: cost },
      paymentAllowances: { [INVESTOR]: cost },
    });

    await ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n));

    expect(await ledger.balanceOf(INVESTOR)).toBe(10n);
    expect(await ledger.balanceOf(SPV)).toBe(990n);
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.paymentBalanceOf(SPV)).toBe(cost);
    expect(await ledger.paymentAllowanceOf(INVESTOR)).toBe(0n);
    expect((await ledger.tokenInfo()).totalSupply).toBe(1_000n);
  });

  it('gửi lại cùng orderId bị chặn trước cả phép kiểm allowance đã bị tiêu hết', async () => {
    const ledger = await issuedLedger(1_000n);
    const order = await settlementOrder(ledger, INVESTOR, 10n);
    seedMockLedger({
      paymentBalances: { [INVESTOR]: order.vndAmount },
      paymentAllowances: { [INVESTOR]: order.vndAmount },
    });

    await ledger.executePurchase(order);

    await expect(ledger.executePurchase(order)).rejects.toThrow(/đã được quyết toán/);
  });

  it('từ chối số VNDB đã chốt không khớp giá hiện tại và không chuyển token', async () => {
    const ledger = await issuedLedger(1_000n);
    const order = await settlementOrder(ledger, INVESTOR, 10n, { vndAmount: 10n * PRICE });
    seedMockLedger({
      paymentBalances: { [INVESTOR]: order.vndAmount * 2n },
      paymentAllowances: { [INVESTOR]: order.vndAmount * 2n },
    });
    await ledger.setPurchasePrice(PRICE * 2n);

    await expect(ledger.executePurchase(order)).rejects.toThrow(/không khớp giá hiện tại/);
    expect(await ledger.balanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.balanceOf(SPV)).toBe(1_000n);
  });

  it('CHẶN khớp lệnh khi nhà đầu tư thiếu VNDB, và KHÔNG chuyển WPT', async () => {
    const ledger = await issuedLedger(1_000n);
    const cost = 10n * PRICE;
    seedMockLedger({
      paymentBalances: { [INVESTOR]: cost - 1n },
      paymentAllowances: { [INVESTOR]: cost },
    });

    await expect(ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n))).rejects.toThrow(/Số dư VNDB không đủ/);
    expect(await ledger.balanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.balanceOf(SPV)).toBe(1_000n);
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(cost - 1n);
  });

  it('CHẶN khớp lệnh khi thiếu ủy quyền VNDB dù số dư đủ', async () => {
    const ledger = await issuedLedger(1_000n);
    const cost = 10n * PRICE;
    seedMockLedger({
      paymentBalances: { [INVESTOR]: cost },
      paymentAllowances: { [INVESTOR]: cost - 1n },
    });

    await expect(ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n))).rejects.toThrow(/Ủy quyền VNDB không đủ/);
    expect(await ledger.balanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(cost);
  });

  it('CHẶN khớp lệnh khi ví SPV thiếu WPT, và KHÔNG trừ VNDB', async () => {
    const ledger = await issuedLedger(5n);
    const cost = 10n * PRICE;
    seedMockLedger({
      paymentBalances: { [INVESTOR]: cost },
      paymentAllowances: { [INVESTOR]: cost },
    });

    await expect(ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n))).rejects.toThrow(/SPV không đủ WPT/);
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(cost);
    expect(await ledger.paymentAllowanceOf(INVESTOR)).toBe(cost);
    expect(await ledger.balanceOf(SPV)).toBe(5n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(0n);
  });

  it('khớp lệnh thất bại thì KHÔNG bên nào đổi số dư (WPT lẫn VNDB)', async () => {
    const ledger = await issuedLedger(1_000n);
    seedMockLedger({ paymentBalances: { [INVESTOR]: 1n }, paymentAllowances: { [INVESTOR]: 1n } });

    const before = {
      wptInvestor: await ledger.balanceOf(INVESTOR),
      wptSpv: await ledger.balanceOf(SPV),
      vndInvestor: await ledger.paymentBalanceOf(INVESTOR),
      vndSpv: await ledger.paymentBalanceOf(SPV),
      allowance: await ledger.paymentAllowanceOf(INVESTOR),
      totalSupply: (await ledger.tokenInfo()).totalSupply,
    };

    await expect(ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n))).rejects.toThrow(LedgerError);

    expect({
      wptInvestor: await ledger.balanceOf(INVESTOR),
      wptSpv: await ledger.balanceOf(SPV),
      vndInvestor: await ledger.paymentBalanceOf(INVESTOR),
      vndSpv: await ledger.paymentBalanceOf(SPV),
      allowance: await ledger.paymentAllowanceOf(INVESTOR),
      totalSupply: (await ledger.tokenInfo()).totalSupply,
    }).toEqual(before);
  });

  it('CHẶN khớp lệnh khi chưa phát hành nguồn cung', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    seedMockLedger({ paymentBalances: { [INVESTOR]: 10n * PRICE }, paymentAllowances: { [INVESTOR]: 10n * PRICE } });

    await expect(ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n))).rejects.toThrow(/Chưa phát hành nguồn cung/);
  });

  it('CHẶN khớp lệnh cho ví chưa KYC hoặc đang bị băng', async () => {
    const ledger = await issuedLedger(1_000n);
    const cost = 10n * PRICE;
    seedMockLedger({
      paymentBalances: { [INVESTOR]: cost, [OTHER]: cost },
      paymentAllowances: { [INVESTOR]: cost, [OTHER]: cost },
    });

    await expect(ledger.executePurchase(await settlementOrder(ledger, OTHER, 10n))).rejects.toThrow(/chưa KYC/);

    await ledger.freeze(INVESTOR, true);
    await expect(ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n))).rejects.toThrow(/đóng băng/);
    expect(await ledger.balanceOf(SPV)).toBe(1_000n);
  });

  it('CHẶN khớp lệnh số lượng <= 0', async () => {
    const ledger = await issuedLedger(1_000n);
    await expect(ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 0n))).rejects.toThrow(/lớn hơn 0/);
  });
});

describe('BE-14 — executeSale: WPT về ví SPV, VNDB về nhà đầu tư, cùng một lần gọi', () => {
  beforeEach(() => resetMockLedger());

  async function investorHolding(held: bigint) {
    const ledger = await issuedLedger(1_000n);
    const cost = held * PRICE;
    seedMockLedger({ paymentBalances: { [INVESTOR]: cost }, paymentAllowances: { [INVESTOR]: cost } });
    await ledger.executePurchase(await settlementOrder(ledger, INVESTOR, held));
    return ledger;
  }

  const balances = async (ledger: Awaited<ReturnType<typeof issuedLedger>>) => ({
    wptInvestor: await ledger.balanceOf(INVESTOR),
    wptSpv: await ledger.balanceOf(SPV),
    vndInvestor: await ledger.paymentBalanceOf(INVESTOR),
    vndSpv: await ledger.paymentBalanceOf(SPV),
    totalSupply: (await ledger.tokenInfo()).totalSupply,
  });

  it('bốn bút toán đúng số, tổng cung giữ nguyên', async () => {
    const ledger = await investorHolding(10n);
    const before = await balances(ledger);

    await ledger.executeSale(await settlementOrder(ledger, INVESTOR, 4n));

    const proceeds = 4n * PRICE;
    expect(await balances(ledger)).toEqual({
      wptInvestor: before.wptInvestor - 4n,
      wptSpv: before.wptSpv + 4n,
      vndInvestor: before.vndInvestor + proceeds,
      vndSpv: before.vndSpv - proceeds,
      totalSupply: before.totalSupply,
    });
  });

  it('CHẶN khi nhà đầu tư thiếu WPT, KHÔNG bên nào đổi số dư', async () => {
    const ledger = await investorHolding(3n);
    const before = await balances(ledger);

    await expect(ledger.executeSale(await settlementOrder(ledger, INVESTOR, 4n))).rejects.toThrow(/Số dư WPT không đủ/);
    expect(await balances(ledger)).toEqual(before);
  });

  it('CHẶN khi ví SPV thiếu VNDB, KHÔNG bên nào đổi số dư', async () => {
    const ledger = await investorHolding(10n);
    seedMockLedger({ paymentBalances: { [SPV]: PRICE } });
    const before = await balances(ledger);

    await expect(ledger.executeSale(await settlementOrder(ledger, INVESTOR, 2n))).rejects.toThrow(/SPV không đủ VNDB/);
    expect(await balances(ledger)).toEqual(before);
  });
});

describe('R3 — canTransfer: kiểm trước, có lý do đọc được', () => {
  beforeEach(() => resetMockLedger());

  it('cho phép khi cả hai đầu đã KYC, không băng, đủ số dư', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.whitelist(OTHER);
    await ledger.mint(INVESTOR, 10n);

    expect(await ledger.canTransfer(INVESTOR, OTHER, 10n)).toEqual({ allowed: true });
  });

  it('trả lý do tiếng Việt cho từng nguyên nhân từ chối, không phải mã lỗi thô', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.mint(INVESTOR, 10n);

    let check = await ledger.canTransfer(INVESTOR, OTHER, 5n);
    expect(check).toMatchObject({ allowed: false });
    expect(check.allowed === false && check.reason).toMatch(/Bên nhận chưa KYC/);

    await ledger.whitelist(OTHER);
    check = await ledger.canTransfer(INVESTOR, OTHER, 11n);
    expect(check.allowed === false && check.reason).toMatch(/Số dư WPT không đủ/);

    await ledger.freeze(OTHER, true);
    check = await ledger.canTransfer(INVESTOR, OTHER, 5n);
    expect(check.allowed === false && check.reason).toMatch(/Bên nhận đang bị đóng băng/);
  });

  it('KHÔNG đổi trạng thái: gọi canTransfer nhiều lần số dư giữ nguyên', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.whitelist(OTHER);
    await ledger.mint(INVESTOR, 10n);

    await ledger.canTransfer(INVESTOR, OTHER, 10n);
    await ledger.canTransfer(INVESTOR, OTHER, 10n);

    expect(await ledger.balanceOf(INVESTOR)).toBe(10n);
    expect(await ledger.balanceOf(OTHER)).toBe(0n);
  });

  it('lý do của canTransfer khớp với lý do transfer thật sự từ chối', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.mint(INVESTOR, 10n);

    const check = await ledger.canTransfer(INVESTOR, OTHER, 5n);
    expect(check.allowed).toBe(false);
    await expect(ledger.transfer(INVESTOR, OTHER, 5n)).rejects.toThrow(/Bên nhận chưa KYC/);
  });

  it('CHẶN kiểm với số lượng <= 0', async () => {
    const ledger = createMockLedger();
    await expect(ledger.canTransfer(INVESTOR, OTHER, 0n)).rejects.toThrow(/lớn hơn 0/);
  });
});

describe('R4 — chốt quyền và đọc số dư theo thời điểm', () => {
  beforeEach(() => resetMockLedger());

  it('mã snapshot đầu tiên là 1 và tăng dần', async () => {
    const ledger = createMockLedger();
    expect((await ledger.takeSnapshot()).snapshotId).toBe(1);
    expect((await ledger.takeSnapshot()).snapshotId).toBe(2);
  });

  it('takeSnapshot trả về cả biên nhận giao dịch và mã snapshot', async () => {
    const ledger = createMockLedger();
    const { tx, snapshotId } = await ledger.takeSnapshot();
    expect(tx.status).toBe('CONFIRMED');
    expect(tx.txHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(snapshotId).toBe(1);
  });

  it('balanceOfAt và totalSupplyAt đọc từ ảnh chụp, không phải số dư hiện thời', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.mint(INVESTOR, 100n);

    const { snapshotId } = await ledger.takeSnapshot();
    await ledger.mint(INVESTOR, 50n);

    expect(await ledger.balanceOfAt(INVESTOR, snapshotId)).toBe(100n);
    expect(await ledger.totalSupplyAt(snapshotId)).toBe(100n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(150n);
  });

  it('mua WPT sau khi chốt quyền thì balanceOfAt ở mã snapshot cũ KHÔNG đổi', async () => {
    const ledger = await issuedLedger(1_000n);
    const cost = 10n * PRICE;
    seedMockLedger({ paymentBalances: { [INVESTOR]: cost }, paymentAllowances: { [INVESTOR]: cost } });

    const { snapshotId } = await ledger.takeSnapshot();
    expect(await ledger.balanceOfAt(INVESTOR, snapshotId)).toBe(0n);
    expect(await ledger.balanceOfAt(SPV, snapshotId)).toBe(1_000n);

    await ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n));

    expect(await ledger.balanceOf(INVESTOR)).toBe(10n);
    expect(await ledger.balanceOfAt(INVESTOR, snapshotId)).toBe(0n);
    expect(await ledger.balanceOfAt(SPV, snapshotId)).toBe(1_000n);
    expect(await ledger.totalSupplyAt(snapshotId)).toBe(1_000n);
  });

  it('CHẶN đọc tại mã snapshot không tồn tại, lý do nêu mã hợp lệ hiện có', async () => {
    const ledger = createMockLedger();

    await expect(ledger.balanceOfAt(INVESTOR, 1)).rejects.toThrow(/Chưa chốt quyền lần nào/);

    await ledger.takeSnapshot();
    await expect(ledger.balanceOfAt(INVESTOR, 9)).rejects.toThrow(/Mã hợp lệ hiện có: 1\.\.1/);
    await expect(ledger.totalSupplyAt(9)).rejects.toThrow(/Mã hợp lệ hiện có: 1\.\.1/);
  });

  it('CHẶN mã snapshot 0, âm hoặc không phải số nguyên (giống require của contract)', async () => {
    const ledger = createMockLedger();
    await ledger.takeSnapshot();

    await expect(ledger.balanceOfAt(INVESTOR, 0)).rejects.toThrow(/số nguyên dương/);
    await expect(ledger.balanceOfAt(INVESTOR, -1)).rejects.toThrow(/số nguyên dương/);
    await expect(ledger.totalSupplyAt(1.5)).rejects.toThrow(/số nguyên dương/);
  });
});

describe('R5 — chia lợi nhuận theo lô', () => {
  beforeEach(() => resetMockLedger());

  async function fundedLedger() {
    const ledger = await issuedLedger(1_000n);
    await ledger.whitelist(OTHER);
    await ledger.transfer(SPV, INVESTOR, 200n);
    await ledger.transfer(SPV, OTHER, 100n);
    seedMockLedger({ profitPool: 1_000_000n });
    return ledger;
  }

  async function openedPeriod(ledger: Awaited<ReturnType<typeof fundedLedger>>, label = 'mock:R5') {
    await ledger.openDistribution(label);
    const found = await ledger.findDistribution(label);
    expect(found).not.toBeNull();
    return found!.distributionId;
  }

  it('chia theo tỉ lệ nắm giữ tại snapshot và trừ đúng quỹ', async () => {
    const ledger = await fundedLedger();
    const id = await openedPeriod(ledger);

    await ledger.distributeBatch(id, [INVESTOR, OTHER]);

    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(200_000n);
    expect(await ledger.paymentBalanceOf(OTHER)).toBe(100_000n);
    expect(await ledger.profitPoolBalance()).toBe(700_000n);
  });

  it('chia nhiều lô cho ra cùng kết quả như chia một lô (kích thước lô do nghiệp vụ)', async () => {
    const ledger = await fundedLedger();
    const id = await openedPeriod(ledger);

    await ledger.distributeBatch(id, [INVESTOR]);
    await ledger.distributeBatch(id, [OTHER]);

    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(200_000n);
    expect(await ledger.paymentBalanceOf(OTHER)).toBe(100_000n);
    expect(await ledger.profitPoolBalance()).toBe(700_000n);
  });

  it('ví đã nhận trong kỳ thì không nhận lần hai, kể cả trùng trong cùng một lô', async () => {
    const ledger = await fundedLedger();
    const id = await openedPeriod(ledger);

    await ledger.distributeBatch(id, [INVESTOR, INVESTOR]);
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(200_000n);

    await ledger.distributeBatch(id, [INVESTOR]);
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(200_000n);
    expect(await ledger.profitPoolBalance()).toBe(800_000n);
    expect(await ledger.isDistributionPaid(id, INVESTOR)).toBe(true);
    expect(await ledger.isDistributionPaid(id, OTHER)).toBe(false);
  });

  it('CHẶN chia khi quỹ thiếu tiền, TRƯỚC khi chuyển cho bất kỳ ai', async () => {
    const ledger = await fundedLedger();
    const id = await openedPeriod(ledger);

    seedMockLedger({ profitPool: 1_000n });

    await expect(ledger.distributeBatch(id, [INVESTOR, OTHER])).rejects.toThrow(
      /không đủ tiền: cần 300000 VNDB cho lô này, chỉ có 1000/,
    );
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.paymentBalanceOf(OTHER)).toBe(0n);
    expect(await ledger.profitPoolBalance()).toBe(1_000n);
  });

  it('CHẶN chia ở mã kỳ không tồn tại', async () => {
    const ledger = await fundedLedger();
    await expect(ledger.distributeBatch(7, [INVESTOR])).rejects.toThrow(/không tồn tại/);
  });

  it('CHẶN mở kỳ khi tổng cung bằng 0', async () => {
    const ledger = createMockLedger();
    seedMockLedger({ profitPool: 1_000n });
    await expect(ledger.openDistribution('mock:R5')).rejects.toThrow(/bằng 0/);
    expect(await ledger.findDistribution('mock:R5')).toBeNull();
  });

  it('CHẶN chia với danh sách ví trống', async () => {
    const ledger = await fundedLedger();
    const id = await openedPeriod(ledger);
    await expect(ledger.distributeBatch(id, [])).rejects.toThrow(/trống/);
  });

  it('quỹ chia của kỳ chốt lúc mở kỳ nên nạp thêm sau đó không đổi phần được chia', async () => {
    const ledger = await fundedLedger();
    const id = await openedPeriod(ledger);

    seedMockLedger({ profitPool: 5_000_000n });
    await ledger.distributeBatch(id, [INVESTOR]);

    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(200_000n);
  });
});

describe('R6 — tất toán', () => {
  beforeEach(() => resetMockLedger());

  it('bật/tắt và đọc lại được trạng thái tất toán', async () => {
    const ledger = createMockLedger();
    expect(await ledger.isSettlementMode()).toBe(false);

    await ledger.setSettlementMode(true);
    expect(await ledger.isSettlementMode()).toBe(true);

    await ledger.setSettlementMode(false);
    expect(await ledger.isSettlementMode()).toBe(false);
  });

  it('đặt và đọc giá NAV, chặn giá <= 0', async () => {
    const ledger = createMockLedger();
    await ledger.setNavRate(123_456n);
    expect(await ledger.navRate()).toBe(123_456n);

    await expect(ledger.setNavRate(0n)).rejects.toThrow(/lớn hơn 0/);
    expect(await ledger.navRate()).toBe(123_456n);
  });

  it('đang tất toán thì chuyển nhượng bị chặn, đốt vẫn chạy', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.whitelist(OTHER);
    await ledger.mint(INVESTOR, 100n);

    await ledger.setSettlementMode(true);

    await expect(ledger.transfer(INVESTOR, OTHER, 10n)).rejects.toThrow(/tất toán/);
    expect(await ledger.balanceOf(INVESTOR)).toBe(100n);
    expect(await ledger.balanceOf(OTHER)).toBe(0n);

    await ledger.burn(INVESTOR, 40n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(60n);
    expect((await ledger.tokenInfo()).totalSupply).toBe(60n);
  });

  it('đang tất toán thì canTransfer trả lý do tất toán, và khớp lệnh bị chặn', async () => {
    const ledger = await issuedLedger(1_000n);
    const cost = 10n * PRICE;
    seedMockLedger({ paymentBalances: { [INVESTOR]: cost }, paymentAllowances: { [INVESTOR]: cost } });
    await ledger.setSettlementMode(true);

    const check = await ledger.canTransfer(SPV, INVESTOR, 10n);
    expect(check.allowed === false && check.reason).toMatch(/tất toán/);
    await expect(ledger.executePurchase(await settlementOrder(ledger, INVESTOR, 10n))).rejects.toThrow(/tất toán/);
    expect(await ledger.balanceOf(SPV)).toBe(1_000n);
  });

  it('tắt tất toán thì chuyển nhượng chạy lại bình thường', async () => {
    const ledger = createMockLedger();
    await ledger.whitelist(INVESTOR);
    await ledger.whitelist(OTHER);
    await ledger.mint(INVESTOR, 100n);

    await ledger.setSettlementMode(true);
    await expect(ledger.transfer(INVESTOR, OTHER, 10n)).rejects.toThrow(/tất toán/);

    await ledger.setSettlementMode(false);
    await ledger.transfer(INVESTOR, OTHER, 10n);
    expect(await ledger.balanceOf(OTHER)).toBe(10n);
  });
});

describe('BE-16 — mintPayment: nạp VNDB vào ví chỉ định', () => {
  beforeEach(() => resetMockLedger());

  it('mock: cộng đúng số dư VNDB (kèm ủy quyền) của ví đích, KHÔNG đụng WPT hay tổng cung', async () => {
    const ledger = createMockLedger();
    seedMockLedger({ paymentBalances: { [INVESTOR]: 5n } });

    const result = await ledger.mintPayment(INVESTOR, 500n);

    expect(result.status).toBe('CONFIRMED');
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(505n);
    expect(await ledger.paymentAllowanceOf(INVESTOR)).toBe(500n);
    expect(await ledger.paymentBalanceOf(OTHER)).toBe(0n);
    expect(await ledger.balanceOf(INVESTOR)).toBe(0n);
    expect((await ledger.tokenInfo()).totalSupply).toBe(0n);
  });

  it('mock: số tiền <= 0 bị từ chối, số dư giữ nguyên', async () => {
    const ledger = createMockLedger();
    await expect(ledger.mintPayment(INVESTOR, 0n)).rejects.toThrow(/lớn hơn 0/);
    await expect(ledger.mintPayment(INVESTOR, -1n)).rejects.toThrow(/lớn hơn 0/);
    expect(await ledger.paymentBalanceOf(INVESTOR)).toBe(0n);
    expect(await ledger.paymentAllowanceOf(INVESTOR)).toBe(0n);
  });

  it('Stellar: ném LedgerNotImplementedError nêu đúng thứ còn thiếu', async () => {
    await expect(createStellarLedger().mintPayment(INVESTOR, 1n)).rejects.toThrow(
      LedgerNotImplementedError,
    );
    await expect(createStellarLedger().mintPayment(INVESTOR, 1n)).rejects.toThrow(/VNDB/);
  });

  it('chain thật: ví vận hành thiếu MINTER_ROLE thì lỗi nêu rõ ví, vai và hợp đồng', async () => {
    const SIGNER = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
    const minterRole = keccak256(toHex('MINTER_ROLE'));
    simulateContract.mockRejectedValueOnce(
      new ContractFunctionRevertedError({
        abi: vndTokenAbi,
        functionName: 'mint',
        data: encodeErrorResult({
          abi: vndTokenAbi,
          errorName: 'AccessControlUnauthorizedAccount',
          args: [SIGNER, minterRole],
        }),
      }),
    );
    const signer = {
      getAddress: async () => SIGNER,
      getAccount: async () => ({ address: SIGNER, type: 'json-rpc' }),
    } as never;

    const failure = createEvmLedger('hardhat-local', signer).mintPayment(INVESTOR, 1n);

    await expect(failure).rejects.toThrow(LedgerError);
    await expect(failure).rejects.toThrow(
      new RegExp(`${SIGNER} thiếu vai MINTER_ROLE trên hợp đồng VNDToken \\(${getContractAddress('hardhat-local', 'VNDToken')}\\)`),
    );
  });
});
