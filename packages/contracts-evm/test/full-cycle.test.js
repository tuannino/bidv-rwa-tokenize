const { wptSupplyCap } = require("../../shared/src/token-parameters.json");
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");
const { seedProjectBalances } = require("./helpers/seed-project-balances");

describe("RWA năng lượng tái tạo — chu kỳ đầu-cuối", function () {
  let bank, treasury, invA, invB, invC, outsider;
  let wpt, registry, compliance, vnd, distributor, redemption;

  const DEC = 0n;

  beforeEach(async function () {
    [bank, treasury, invA, invB, invC, outsider] = await ethers.getSigners();

    wpt = await ethers.deployContract("ProjectToken", ["Wind Power Token", "WPT", DEC, bank.address, wptSupplyCap]);
    registry = await ethers.deployContract("IdentityRegistry", [bank.address]);
    compliance = await ethers.deployContract("ModularCompliance", [bank.address]);
    const allowAll = await ethers.deployContract("AllowAllModule");
    await wpt.setIdentityRegistry(await registry.getAddress());
    await wpt.setCompliance(await compliance.getAddress());
    await compliance.bindToken(await wpt.getAddress());
    await compliance.addModule(await allowAll.getAddress());
    vnd = await ethers.deployContract("VNDToken", [bank.address]);

    distributor = await ethers.deployContract("ProfitDistributor", [
      await wpt.getAddress(),
      await vnd.getAddress(),
      bank.address,
    ]);
    redemption = await ethers.deployContract("Redemption", [
      await wpt.getAddress(),
      await vnd.getAddress(),
      1_000_000n,
      bank.address,
    ]);

    const SNAPSHOT_ROLE = await wpt.SNAPSHOT_ROLE();
    await wpt.grantRole(SNAPSHOT_ROLE, await distributor.getAddress());

    await registry.batchRegisterIdentity(
      [treasury.address, invA.address, invB.address, invC.address],
      [704, 704, 704, 704],
    );
  });

  it("Mint: chỉ MINTER mint được và chỉ mint cho ví đã KYC", async function () {
    await expect(wpt.mintInitialSupply(outsider.address, 100n))
      .to.be.revertedWithCustomError(wpt, "IdentityNotVerified")
      .withArgs(outsider.address);
    await seedProjectBalances(wpt, bank, bank, [
      { wallet: invA, amount: 6000n },
      { wallet: invB, amount: 4000n },
    ]);
    expect(await wpt.totalSupply()).to.equal(10000n);
    expect(await wpt.balanceOf(invA.address)).to.equal(6000n);

    await expect(wpt.connect(invA).mint(bank.address, 1n)).to.be.revertedWithCustomError(
      wpt, "AccessControlUnauthorizedAccount"
    );
  });

  it("Chuyển nhượng có kiểm soát: chặn ví chưa KYC và ví bị đóng băng", async function () {
    await seedProjectBalances(wpt, bank, bank, [{ wallet: invA, amount: 1000n }]);

    await expect(wpt.connect(invA).transfer(outsider.address, 10n))
      .to.be.revertedWithCustomError(wpt, "IdentityNotVerified")
      .withArgs(outsider.address);

    await wpt.connect(invA).transfer(invB.address, 100n);
    expect(await wpt.balanceOf(invB.address)).to.equal(100n);

    await wpt.setAddressFrozen(invA.address, true);
    await expect(wpt.connect(invA).transfer(invB.address, 1n))
      .to.be.revertedWithCustomError(wpt, "WalletFrozen")
      .withArgs(invA.address);
  });

  it("Clawback: agent thu hồi WPT từ ví bị băng về ví thu hồi", async function () {
    await seedProjectBalances(wpt, bank, bank, [{ wallet: invA, amount: 500n }]);
    await wpt.setAddressFrozen(invA.address, true);

    await wpt.forcedTransfer(invA.address, treasury.address, 500n);
    expect(await wpt.balanceOf(invA.address)).to.equal(0n);
    expect(await wpt.balanceOf(treasury.address)).to.equal(500n);
  });

  it("Snapshot công bằng: chuyển nhượng SAU khi chốt kỳ không đổi phần được chia của kỳ đó", async function () {
    await seedProjectBalances(wpt, bank, bank, [
      { wallet: invA, amount: 6000n },
      { wallet: invB, amount: 4000n },
    ]);

    const amountQ1 = 300_000_000n;
    await vnd.mint(bank.address, amountQ1);
    await vnd.approve(await distributor.getAddress(), amountQ1);
    await distributor.createDistribution(amountQ1, "2026-Q1");

    await wpt.connect(invA).transfer(invB.address, 2000n);

    expect(await distributor.entitlementOf(0, invA.address)).to.equal(180_000_000n);
    expect(await distributor.entitlementOf(0, invB.address)).to.equal(120_000_000n);
  });

  it("Tính & chia lợi nhuận: preview đúng, claim đúng, không claim hai lần", async function () {
    await seedProjectBalances(wpt, bank, bank, [
      { wallet: invA, amount: 6000n },
      { wallet: invB, amount: 4000n },
    ]);

    const amountQ1 = 300_000_000n;
    await vnd.mint(bank.address, amountQ1);
    await vnd.approve(await distributor.getAddress(), amountQ1);
    await distributor.createDistribution(amountQ1, "2026-Q1");

    expect(await distributor.previewClaim(0, invA.address)).to.equal(180_000_000n);
    expect(await distributor.previewClaim(0, invB.address)).to.equal(120_000_000n);

    await distributor.connect(invA).claim(0);
    expect(await vnd.balanceOf(invA.address)).to.equal(180_000_000n);
    expect(await distributor.previewClaim(0, invA.address)).to.equal(0n);

    await distributor.connect(invA).claim(0);
    expect(await vnd.balanceOf(invA.address)).to.equal(180_000_000n);

    await distributor.distributeTo(0, [invB.address]);
    expect(await vnd.balanceOf(invB.address)).to.equal(120_000_000n);
  });

  it("Đóng kỳ: sau thời hạn nhận, phần chưa nhận trở về quỹ chưa phân bổ", async function () {
    await seedProjectBalances(wpt, bank, bank, [
      { wallet: invA, amount: 6000n },
      { wallet: invB, amount: 4000n },
    ]);

    const amountQ1 = 300_000_000n;
    await vnd.mint(bank.address, amountQ1);
    await vnd.approve(await distributor.getAddress(), amountQ1);
    await distributor.createDistribution(amountQ1, "2026-Q1");

    await distributor.connect(invA).claim(0);

    await expect(distributor.closeDistribution(0)).to.be.revertedWith("chua het han nhan");

    await time.increase(181 * 24 * 60 * 60);
    const fund = await distributor.getAddress();
    const before = await vnd.balanceOf(fund);
    await distributor.closeDistribution(0);
    expect(await vnd.balanceOf(fund)).to.equal(before);
    expect(await vnd.balanceOf(treasury.address)).to.equal(0n);
    expect(await distributor.totalReserved()).to.equal(0n);
    expect(await distributor.unallocatedBalance()).to.equal(120_000_000n);
  });

  it("Hoàn vốn: đốt WPT đổi VND theo tỷ giá; giảm tổng cung", async function () {
    await seedProjectBalances(wpt, bank, bank, [{ wallet: invA, amount: 1000n }]);

    const liq = 2_000_000_000n;
    await vnd.mint(bank.address, liq);
    await vnd.approve(await redemption.getAddress(), liq);
    await redemption.fund(liq);

    await wpt.connect(invA).approve(await redemption.getAddress(), 800n);
    await redemption.connect(invA).redeem(800n);

    expect(await wpt.balanceOf(invA.address)).to.equal(200n);
    expect(await wpt.totalSupply()).to.equal(200n);
    expect(await vnd.balanceOf(invA.address)).to.equal(800_000_000n);

    await redemption.setPaused(true);
    await wpt.connect(invA).approve(await redemption.getAddress(), 100n);
    await expect(redemption.connect(invA).redeem(100n)).to.be.revertedWith("dang tam dung");
  });

  it("Hai kỳ liên tiếp: cơ cấu sở hữu đổi giữa hai kỳ, mỗi kỳ chia theo snapshot của kỳ đó", async function () {
    await seedProjectBalances(wpt, bank, bank, [
      { wallet: invA, amount: 6000n },
      { wallet: invB, amount: 4000n },
    ]);

    await vnd.mint(bank.address, 300_000_000n);
    await vnd.approve(await distributor.getAddress(), 300_000_000n);
    await distributor.createDistribution(300_000_000n, "2026-Q1");

    await wpt.connect(invA).transfer(invB.address, 1000n);

    await vnd.mint(bank.address, 200_000_000n);
    await vnd.approve(await distributor.getAddress(), 200_000_000n);
    await distributor.createDistribution(200_000_000n, "2026-Q2");

    expect(await distributor.entitlementOf(0, invA.address)).to.equal(180_000_000n);
    expect(await distributor.entitlementOf(1, invA.address)).to.equal(100_000_000n);

    await distributor.connect(invA).claimMany([0, 1]);
    expect(await vnd.balanceOf(invA.address)).to.equal(280_000_000n);
  });
});
