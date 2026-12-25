const { wptSupplyCap } = require("../../shared/src/token-parameters.json");
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");
const { seedProjectBalances } = require("../test/helpers/seed-project-balances");

const EXPLORER = "https://sepolia.etherscan.io";
const ONLY = (process.env.ONLY || "").toLowerCase();

const need = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`Thiếu biến môi trường ${k}`);
  return v;
};

let step = 0;
const results = [];

function head(t) {
  console.log(`\n${"=".repeat(72)}\n  ${t}\n${"=".repeat(72)}`);
}

async function send(label, txPromise) {
  step += 1;
  process.stdout.write(`  [${step}] ${label} ... `);
  const tx = await txPromise;
  const rc = await tx.wait();
  const ok = rc.status === 1;
  console.log(ok ? "CONFIRMED" : "FAILED");
  console.log(`      tx:   ${tx.hash}`);
  console.log(`      link: ${EXPLORER}/tx/${tx.hash}`);
  console.log(`      gas:  ${rc.gasUsed.toString()}`);
  results.push({ step, label, hash: tx.hash, ok, gas: rc.gasUsed.toString() });
  if (!ok) throw new Error(`Giao dịch thất bại: ${label}`);
  return rc;
}

function assertEq(label, actual, expected) {
  const a = actual.toString();
  const e = expected.toString();
  const ok = a === e;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}: ${a}${ok ? "" : ` (kỳ vọng ${e})`}`);
  results.push({ label, ok, actual: a, expected: e });
  if (!ok) throw new Error(`DoD không đạt: ${label}`);
}

const ADDRESSES_FILE = path.resolve(__dirname, "../../shared/src/addresses.json");

function assertNoVaultSuite(chainId, book) {
  const record = Object.values(book.chains ?? {}).find((entry) => BigInt(entry.chainId) === BigInt(chainId));
  if (record?.contracts?.SpvPaymentVault) {
    throw new Error("Từ chối: bộ hợp đồng có vault, dùng runbook OP-05 (docs/TESTNET_SEPOLIA.md).");
  }
}

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  assertNoVaultSuite(chainId, JSON.parse(fs.readFileSync(ADDRESSES_FILE, "utf8")));
  if (network.name === "hardhat") {
    throw new Error("Script này dành cho testnet. Thêm --network sepolia.");
  }

  const [bank] = await ethers.getSigners();
  const investorA = need("INVESTOR_A");
  const investorB = process.env.INVESTOR_B || investorA;

  head("MÔI TRƯỜNG");
  console.log(`  Mạng:          ${network.name}`);
  console.log(`  Ví ngân hàng:  ${bank.address}`);
  const ethBal = await ethers.provider.getBalance(bank.address);
  console.log(`  Số dư ETH:     ${ethers.formatEther(ethBal)}`);
  if (ethBal === 0n) throw new Error("Ví ngân hàng hết ETH test. Nạp qua faucet Sepolia.");

  const project = await ethers.getContractAt("ProjectToken", need("ADDR_PROJECT_TOKEN"));
  if (await project.cap() !== BigInt(wptSupplyCap)) throw new Error("WPT cap không đúng cấu hình");
  const payout = await ethers.getContractAt("VNDToken", need("ADDR_VND_TOKEN"));
  const registry = await ethers.getContractAt("IdentityRegistry", need("ADDR_IDENTITY_REGISTRY"));
  const compliance = await ethers.getContractAt(
    "ModularCompliance",
    need("ADDR_MODULAR_COMPLIANCE")
  );
  const allowAllModule = need("ADDR_ALLOW_ALL_MODULE");

  head("BU7 - ĐỌC ĐƯỢC THÔNG TIN TOKEN TRÊN TESTNET");
  const [nm, sym, dec] = await Promise.all([project.name(), project.symbol(), project.decimals()]);
  console.log(`  Token dự án:   ${nm} (${sym}), decimals ${dec}`);
  console.log(`  Token chi trả: ${await payout.name()} (${await payout.symbol()})`);
  console.log(`  Link contract: ${EXPLORER}/address/${await project.getAddress()}`);
  if (sym !== "WPT") {
    console.log(`  WARN  ký hiệu là "${sym}", kỳ vọng "WPT" (nợ P1 đổi tên chưa xong)`);
  }
  assertEq("phiên bản ERC-3643 PoC", await project.version(), "4.1.6-poc");
  assertEq(
    "ProjectToken nối đúng IdentityRegistry",
    (await project.identityRegistry()).toLowerCase(),
    (await registry.getAddress()).toLowerCase()
  );
  assertEq(
    "ProjectToken nối đúng ModularCompliance",
    (await project.compliance()).toLowerCase(),
    (await compliance.getAddress()).toLowerCase()
  );
  assertEq(
    "ModularCompliance gắn đúng ProjectToken",
    (await compliance.getTokenBound()).toLowerCase(),
    (await project.getAddress()).toLowerCase()
  );
  assertEq("AllowAllModule đã gắn", await compliance.isModuleBound(allowAllModule), true);
  assertEq("ProjectToken có domain permit", await project.DOMAIN_SEPARATOR() !== ethers.ZeroHash, true);
  assertEq("VNDToken có domain permit", await payout.DOMAIN_SEPARATOR() !== ethers.ZeroHash, true);

  if (!ONLY || ONLY === "p4") {
    await assertP4Ready(project);
  }

  if (!ONLY || ONLY === "p4") {
    head("P4 - PHÁT HÀNH WPT");
    const before = await project.balanceOf(investorA);
    console.log(`  Số dư WPT của A trước: ${before}`);

    if (!(await registry.isVerified(investorA))) {
      await send("đăng ký nhà đầu tư A", registry.registerIdentity(investorA, 704));
    } else {
      console.log("  (A đã xác minh, bỏ qua)");
    }
    assertEq("A đã xác minh", await registry.isVerified(investorA), true);

    const MINT = 100n;
    await seedProjectBalances(project, bank, bank, [{ wallet: investorA, amount: MINT }]);
    assertEq("số dư WPT của A sau mint", await project.balanceOf(investorA), before + MINT);
  }

  if (!ONLY || ONLY === "p7") {
    head("P7 - CHIA LỢI TỨC");
    const distributor = await ethers.getContractAt(
      "ProfitDistributorOracle",
      need("ADDR_PROFIT_DISTRIBUTOR")
    );
    const distAddr = await distributor.getAddress();

    const hasSnap = await project.hasRole(await project.SNAPSHOT_ROLE(), distAddr);
    assertEq("distributor có SNAPSHOT_ROLE", hasSnap, true);

    const AMOUNT = 1_000_000n;
    const bankVnd = await payout.balanceOf(bank.address);
    console.log(`  Số dư VNDB của ngân hàng: ${bankVnd}`);
    if (bankVnd < AMOUNT) {
      await send(`mint ${AMOUNT} VNDB cho ngân hàng`, payout.mint(bank.address, AMOUNT));
    }
    await send("approve VNDB cho distributor", payout.approve(distAddr, AMOUNT));

    const period = `DOD-${Date.now()}`;
    await send(`tạo kỳ chia ${AMOUNT} VNDB`, distributor.createDistribution(AMOUNT, period));

    const id = (await distributor.distributionsCount()) - 1n;
    const d = await distributor.distributions(id);
    console.log(`  Kỳ id=${id}, snapshotId=${d.snapshotId}, tổng cung tại snapshot=${d.supplyAtSnapshot}`);
    assertEq("tổng tiền kỳ chia", d.amount, AMOUNT);

    const entA = await distributor.entitlementOf(id, investorA);
    const entB = await distributor.entitlementOf(id, investorB);
    console.log(`  Phần của A: ${entA}   Phần của B: ${entB}`);
    assertEq(
      "tổng phần chia không vượt tổng tiền",
      entA + entB <= AMOUNT,
      true
    );

    const vndBeforeA = await payout.balanceOf(investorA);
    await send("chia hộ cho A", distributor.distributeTo(id, [investorA]));
    assertEq("VNDB của A sau khi nhận", await payout.balanceOf(investorA), vndBeforeA + entA);
    assertEq("A đã được đánh dấu đã nhận", await distributor.hasClaimed(id, investorA), true);

    if (process.env.ADDR_ENERGY_ORACLE) {
      head("P7 - NHÁNH ORACLE SẢN LƯỢNG");
      const oracle = await ethers.getContractAt("EnergyOracle", process.env.ADDR_ENERGY_ORACLE);
      const pid = Math.floor(Date.now() / 1000);
      await send(
        `nộp số liệu sản lượng kỳ ${pid}`,
        oracle.submitReading(pid, 1_000_000, 2_000, 500_000_000, 3_000)
      );
      assertEq("kỳ oracle đã chốt", await oracle.isFinalized(pid), true);
      const profit = await oracle.distributableProfitVnd(pid);
      console.log(`  Lợi nhuận phân phối theo oracle: ${profit}`);
      assertEq("lợi nhuận phân phối đúng công thức", profit, 450_000_000n);
    } else {
      console.log("\n  (Bỏ qua nhánh oracle: chưa đặt ADDR_ENERGY_ORACLE)");
    }
  }

  if (!ONLY || ONLY === "p12") {
    head("P12 - TẤT TOÁN");
    const redemption = await ethers.getContractAt("Redemption", need("ADDR_REDEMPTION"));
    const redAddr = await redemption.getAddress();

    const rate = await redemption.rate();
    const paused = await redemption.paused();
    console.log(`  Tỷ giá: ${rate} VNDB / WPT     Tạm dừng: ${paused}`);
    assertEq("không ở trạng thái tạm dừng", paused, false);

    const REDEEM = 10n;
    const quote = await redemption.quote(REDEEM);
    console.log(`  Quote cho ${REDEEM} WPT: ${quote} VNDB`);

    const liq = await payout.balanceOf(redAddr);
    console.log(`  Thanh khoản VNDB của hợp đồng: ${liq}`);
    if (liq < quote) {
      const gap = quote - liq;
      await send(`mint ${gap} VNDB để nạp kho`, payout.mint(bank.address, gap));
      await send("approve VNDB cho Redemption", payout.approve(redAddr, gap));
      await send(`nạp kho ${gap} VNDB`, redemption.fund(gap));
    }
    assertEq("thanh khoản đủ cho lần tất toán", (await payout.balanceOf(redAddr)) >= quote, true);

    const wptBank = await project.balanceOf(bank.address);
    if (wptBank < REDEEM) {
      if (!(await registry.isVerified(bank.address))) {
        await send("đăng ký ví ngân hàng", registry.registerIdentity(bank.address, 704));
      }
      await send(`mint ${REDEEM} WPT vào ví SPV`, project.mint(bank.address, REDEEM));
    }

    const supplyBefore = await project.totalSupply();
    const vndBefore = await payout.balanceOf(bank.address);

    await send("approve WPT cho Redemption", project.approve(redAddr, REDEEM));
    await send(`tất toán ${REDEEM} WPT`, redemption.redeem(REDEEM));

    assertEq("tổng cung WPT giảm đúng", await project.totalSupply(), supplyBefore - REDEEM);
    assertEq("VNDB nhận về đúng quote", (await payout.balanceOf(bank.address)) - vndBefore, quote);
  }

  head("TỔNG KẾT NGHIỆM THU");
  const failed = results.filter((r) => r.ok === false);
  const txs = results.filter((r) => r.hash);
  console.log(`  Giao dịch đã gửi: ${txs.length}`);
  console.log(`  Kiểm tra thất bại: ${failed.length}`);
  console.log("\n  Danh sách giao dịch để dán vào checkpoint:");
  for (const t of txs) {
    console.log(`    - ${t.label}: ${EXPLORER}/tx/${t.hash}`);
  }
  if (failed.length > 0) {
    console.log("\n  => KHÔNG ĐẠT DoD.");
    process.exitCode = 1;
  } else {
    console.log("\n  => ĐẠT DoD trên testnet.");
  }
}

async function assertP4Ready(project) {
  if (!(await project.initialSupplyMinted())) {
    throw new Error(
      "Từ chối P4 trước khi gửi giao dịch: nguồn cung đầu chưa phát hành; " +
      "script cũ sẽ mintInitialSupply vào ví ngân hàng và khoá sai ví SPV. Dùng luồng vault/OP-05.",
    );
  }
}

module.exports = { assertP4Ready, assertNoVaultSuite };

if (require.main === module) main().catch((e) => {
  console.error(`\n  LỖI: ${e.message}`);
  process.exitCode = 1;
});
