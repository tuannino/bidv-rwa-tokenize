const { wptSupplyCap } = require("../../shared/src/token-parameters.json");
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { seedProjectBalances } = require("./helpers/seed-project-balances");

describe("Oracle sản lượng điện + chia lợi nhuận theo công thức", function () {
  let bank, reporter2, invA, invB;
  let wpt, registry, compliance, vnd, oracle, distributor;

  const DEC = 0n;
  const PERIOD = 202601n;

  beforeEach(async function () {
    [bank, reporter2, invA, invB] = await ethers.getSigners();

    wpt = await ethers.deployContract("ProjectToken", ["Wind Power Token", "WPT", DEC, bank.address, wptSupplyCap]);
    registry = await ethers.deployContract("IdentityRegistry", [bank.address]);
    compliance = await ethers.deployContract("ModularCompliance", [bank.address]);
    const allowAll = await ethers.deployContract("AllowAllModule");
    await wpt.setIdentityRegistry(await registry.getAddress());
    await wpt.setCompliance(await compliance.getAddress());
    await compliance.bindToken(await wpt.getAddress());
    await compliance.addModule(await allowAll.getAddress());
    vnd = await ethers.deployContract("VNDToken", [bank.address]);
    oracle = await ethers.deployContract("EnergyOracle", [bank.address]);

    distributor = await ethers.deployContract("ProfitDistributorOracle", [
      await wpt.getAddress(),
      await vnd.getAddress(),
      await oracle.getAddress(),
      bank.address,
    ]);

    await wpt.grantRole(await wpt.SNAPSHOT_ROLE(), await distributor.getAddress());

    await registry.batchRegisterIdentity([invA.address, invB.address], [704, 704]);
    await seedProjectBalances(wpt, bank, bank, [
      { wallet: invA, amount: 6000n },
      { wallet: invB, amount: 4000n },
    ]);
  });

  it("Công thức lợi nhuận: gross = kWh×giá, net = gross−opex, chia = net×share", async function () {
    await oracle.submitReading(PERIOD, 1_000_000n, 2_000n, 200_000_000n, 8000);

    expect(await oracle.grossRevenueVnd(PERIOD)).to.equal(2_000_000_000n);
    expect(await oracle.netRevenueVnd(PERIOD)).to.equal(1_800_000_000n);
    expect(await oracle.distributableProfitVnd(PERIOD)).to.equal(1_440_000_000n);
    expect(await oracle.isFinalized(PERIOD)).to.equal(true);
  });

  it("Đa xác nhận: cần đủ 2 reporter khớp số liệu mới chốt; số liệu lệch bị từ chối", async function () {
    await oracle.setRequiredConfirmations(2);
    await oracle.grantRole(await oracle.REPORTER_ROLE(), reporter2.address);

    await oracle.submitReading(PERIOD, 1_000_000n, 2_000n, 200_000_000n, 8000);
    expect(await oracle.isFinalized(PERIOD)).to.equal(false);

    await expect(
      oracle.connect(reporter2).submitReading(PERIOD, 999_999n, 2_000n, 200_000_000n, 8000)
    ).to.be.reverted;

    await oracle.connect(reporter2).submitReading(PERIOD, 1_000_000n, 2_000n, 200_000_000n, 8000);
    expect(await oracle.isFinalized(PERIOD)).to.equal(true);
  });

  it("Tạo đợt chia từ oracle rồi nhà đầu tư nhận đúng theo tỷ lệ nắm giữ", async function () {
    await oracle.submitReading(PERIOD, 1_000_000n, 2_000n, 200_000_000n, 8000);
    const amount = await oracle.distributableProfitVnd(PERIOD);

    await vnd.mint(bank.address, amount);
    await vnd.approve(await distributor.getAddress(), amount);

    await distributor.createDistributionFromOracle(PERIOD);

    expect(await distributor.previewClaim(0, invA.address)).to.equal(864_000_000n);
    expect(await distributor.previewClaim(0, invB.address)).to.equal(576_000_000n);

    await distributor.connect(invA).claim(0);
    await distributor.connect(invB).claim(0);
    expect(await vnd.balanceOf(invA.address)).to.equal(864_000_000n);
    expect(await vnd.balanceOf(invB.address)).to.equal(576_000_000n);
  });

  it("Không chia được khi oracle chưa chốt, và không chia trùng một kỳ", async function () {
    await oracle.setRequiredConfirmations(2);
    await oracle.submitReading(PERIOD, 1_000_000n, 2_000n, 200_000_000n, 8000);

    await vnd.mint(bank.address, 10_000_000_000n);
    await vnd.approve(await distributor.getAddress(), 10_000_000_000n);

    await expect(distributor.createDistributionFromOracle(PERIOD)).to.be.reverted;

    await oracle.grantRole(await oracle.REPORTER_ROLE(), reporter2.address);
    await oracle.connect(reporter2).submitReading(PERIOD, 1_000_000n, 2_000n, 200_000_000n, 8000);
    await distributor.createDistributionFromOracle(PERIOD);

    await expect(distributor.createDistributionFromOracle(PERIOD)).to.be.reverted;
  });

  it("opex vượt doanh thu => lợi nhuận chia = 0 (không âm)", async function () {
    await oracle.submitReading(PERIOD, 1_000n, 2_000n, 5_000_000n, 8000);
    expect(await oracle.netRevenueVnd(PERIOD)).to.equal(0n);
    expect(await oracle.distributableProfitVnd(PERIOD)).to.equal(0n);
  });
});
