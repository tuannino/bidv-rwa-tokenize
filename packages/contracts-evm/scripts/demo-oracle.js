const { wptSupplyCap } = require("../../shared/src/token-parameters.json");
const { ethers } = require("hardhat");
const { seedProjectBalances } = require("../test/helpers/seed-project-balances");

function vnd(n) {
  return n.toLocaleString("vi-VN");
}

async function main() {
  const [bank, oem, auditor, invA, invB] = await ethers.getSigners();

  const wpt = await ethers.deployContract("ProjectToken", ["Wind Power Token", "WPT", 0, bank.address, wptSupplyCap]);
  const registry = await ethers.deployContract("IdentityRegistry", [bank.address]);
  const compliance = await ethers.deployContract("ModularCompliance", [bank.address]);
  const allowAll = await ethers.deployContract("AllowAllModule");
  await wpt.setIdentityRegistry(await registry.getAddress());
  await wpt.setCompliance(await compliance.getAddress());
  await compliance.bindToken(await wpt.getAddress());
  await compliance.addModule(await allowAll.getAddress());
  const vndToken = await ethers.deployContract("VNDToken", [bank.address]);
  const oracle = await ethers.deployContract("EnergyOracle", [bank.address]);
  const dist = await ethers.deployContract("ProfitDistributorOracle", [
    await wpt.getAddress(),
    await vndToken.getAddress(),
    await oracle.getAddress(),
    bank.address,
  ]);
  await wpt.grantRole(await wpt.SNAPSHOT_ROLE(), await dist.getAddress());

  await registry.batchRegisterIdentity([invA.address, invB.address], [704, 704]);
  await seedProjectBalances(wpt, bank, bank, [
    { wallet: invA, amount: 6000n },
    { wallet: invB, amount: 4000n },
  ]);
  console.log("Phát hành WPT: A=6000 (60%), B=4000 (40%), tổng cung =", (await wpt.totalSupply()).toString());

  await oracle.setRequiredConfirmations(2);
  await oracle.grantRole(await oracle.REPORTER_ROLE(), oem.address);
  await oracle.grantRole(await oracle.REPORTER_ROLE(), auditor.address);

  const PERIOD = 202601n;
  console.log("\n[Q1] O&M đẩy số liệu: 1.000.000 kWh × 2.000 VND, opex 200.000.000, chia 80%");
  await oracle.connect(oem).submitReading(PERIOD, 1_000_000n, 2_000n, 200_000_000n, 8000);
  console.log("     Đã chốt?", await oracle.isFinalized(PERIOD), "(mới 1/2 xác nhận)");
  console.log("[Q1] Kiểm toán độc lập xác nhận cùng số liệu...");
  await oracle.connect(auditor).submitReading(PERIOD, 1_000_000n, 2_000n, 200_000_000n, 8000);
  console.log("     Đã chốt?", await oracle.isFinalized(PERIOD));

  console.log("\n     Doanh thu (gross) :", vnd(await oracle.grossRevenueVnd(PERIOD)), "VND");
  console.log("     Lãi ròng   (net) :", vnd(await oracle.netRevenueVnd(PERIOD)), "VND");
  const payout = await oracle.distributableProfitVnd(PERIOD);
  console.log("     Chia được        :", vnd(payout), "VND (80%)");

  await vndToken.mint(bank.address, payout);
  await vndToken.approve(await dist.getAddress(), payout);
  await dist.createDistributionFromOracle(PERIOD);
  console.log("\n[Q1] Tạo đợt chia #0 từ oracle. Suất chia theo snapshot sở hữu:");
  console.log("     A (60%) nhận:", vnd(await dist.previewClaim(0, invA.address)), "VND");
  console.log("     B (40%) nhận:", vnd(await dist.previewClaim(0, invB.address)), "VND");

  await dist.connect(invA).claim(0);
  await dist.connect(invB).claim(0);
  console.log("     Số dư VND A:", vnd(await vndToken.balanceOf(invA.address)));
  console.log("     Số dư VND B:", vnd(await vndToken.balanceOf(invB.address)));
  console.log("\nHoàn tất demo oracle.");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
