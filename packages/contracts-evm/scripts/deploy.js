const { wptIssuePriceVnd, wptSupplyCap } = require("../../shared/src/token-parameters.json");
const fs = require("fs");
const path = require("path");
const { ethers, network, artifacts } = require("hardhat");

const SHARED_DIR = path.resolve(__dirname, "../../shared");
const ADDRESSES_FILE = path.join(SHARED_DIR, "src/addresses.json");
const GENERATED_ABI_DIR = path.join(SHARED_DIR, "generated");

function chainKeyFor(chainId) {
  if (chainId === 31337n || chainId === 1337n) return "hardhat-local";
  return "evm";
}

async function exportAbi(contractName) {
  const artifact = await artifacts.readArtifact(contractName);
  fs.mkdirSync(GENERATED_ABI_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(GENERATED_ABI_DIR, `${contractName}.abi.json`),
    `${JSON.stringify(artifact.abi, null, 2)}\n`,
    "utf8",
  );
}

async function ensureApplicationSignerRole(token, roleName, account) {
  const role = await token[roleName]();
  if (!(await token.hasRole(role, account))) {
    await (await token.grantRole(role, account)).wait();
  }
}

function writeAddresses(chainKey, record) {
  let book = { _comment: "", chains: {} };
  if (fs.existsSync(ADDRESSES_FILE)) {
    try {
      book = JSON.parse(fs.readFileSync(ADDRESSES_FILE, "utf8"));
    } catch {
    }
  }
  const { deployedAt: _old, ...previous } = book.chains?.[chainKey] ?? {};
  const { deployedAt: _new, ...next } = record;
  if (JSON.stringify(previous) === JSON.stringify(next)) return false;

  book._comment =
    "SINH TỰ ĐỘNG bởi packages/contracts-evm/scripts/deploy.js — đừng sửa tay. " +
    "Địa chỉ hardhat-local là tất định (cùng deployer + cùng thứ tự deploy) nên commit được, " +
    "dùng cả ở free-tier (không có filesystem).";
  book.chains = { ...(book.chains || {}), [chainKey]: record };
  fs.mkdirSync(path.dirname(ADDRESSES_FILE), { recursive: true });
  fs.writeFileSync(ADDRESSES_FILE, `${JSON.stringify(book, null, 2)}\n`, "utf8");
  return true;
}

async function main() {
  const [deployer] = await ethers.getSigners();
  const admin = deployer.address;
  const { chainId } = await ethers.provider.getNetwork();
  const chainKey = chainKeyFor(chainId);

  console.log(`Mạng: ${network.name} (chainId=${chainId}) -> chainKey="${chainKey}"`);
  console.log(`Người triển khai (ngân hàng): ${admin}`);

  const wpt = await ethers.deployContract("ProjectToken", [
    "Wind Power Token",
    "WPT",
    0,
    admin,
    wptSupplyCap,
  ]);
  await wpt.waitForDeployment();
  const firstDeploymentReceipt = await wpt.deploymentTransaction().wait();
  const deployBlock = firstDeploymentReceipt.blockNumber;

  const vnd = await ethers.deployContract("VNDToken", [admin]);
  await vnd.waitForDeployment();

  const distributor = await ethers.deployContract("ProfitDistributor", [
    await wpt.getAddress(),
    await vnd.getAddress(),
    admin,
  ]);
  await distributor.waitForDeployment();

  const rate = 1_000_000n;
  const redemption = await ethers.deployContract("Redemption", [
    await wpt.getAddress(),
    await vnd.getAddress(),
    rate,
    admin,
  ]);
  await redemption.waitForDeployment();

  const identityRegistry = await ethers.deployContract("IdentityRegistry", [admin]);
  await identityRegistry.waitForDeployment();

  const modularCompliance = await ethers.deployContract("ModularCompliance", [admin]);
  await modularCompliance.waitForDeployment();

  const allowAllModule = await ethers.deployContract("AllowAllModule");
  await allowAllModule.waitForDeployment();

  const vault = await ethers.deployContract("SpvPaymentVault", [
    await wpt.getAddress(),
    await vnd.getAddress(),
    admin,
  ]);
  await vault.waitForDeployment();

  const settlement = await ethers.deployContract("OrderSettlement", [
    await vault.getAddress(),
    admin,
    wptIssuePriceVnd,
  ]);
  await settlement.waitForDeployment();

  await (await wpt.setIdentityRegistry(await identityRegistry.getAddress())).wait();
  await (await wpt.setCompliance(await modularCompliance.getAddress())).wait();
  await (await modularCompliance.bindToken(await wpt.getAddress())).wait();
  await (await modularCompliance.addModule(await allowAllModule.getAddress())).wait();

  const vaultAddress = await vault.getAddress();
  await (await identityRegistry.registerIdentity(vaultAddress, 704)).wait();
  for (const roleName of ["CONFIG_ROLE", "WITHDRAWER_ROLE", "PAUSER_ROLE"]) {
    await (await vault.grantRole(await vault[roleName](), admin)).wait();
  }
  await (await vault.grantRole(await vault.MATCHER_ROLE(), await settlement.getAddress())).wait();
  for (const roleName of ["OPERATOR_ROLE", "PRICE_ROLE", "PAUSER_ROLE"]) {
    await (await settlement.grantRole(await settlement[roleName](), admin)).wait();
  }

  const SNAPSHOT_ROLE = await wpt.SNAPSHOT_ROLE();
  await (await wpt.grantRole(SNAPSHOT_ROLE, await distributor.getAddress())).wait();
  await ensureApplicationSignerRole(wpt, "MINTER_ROLE", admin);
  await ensureApplicationSignerRole(wpt, "AGENT_ROLE", admin);

  const contracts = {
    ProjectToken: await wpt.getAddress(),
    VNDToken: await vnd.getAddress(),
    ProfitDistributor: await distributor.getAddress(),
    Redemption: await redemption.getAddress(),
    IdentityRegistry: await identityRegistry.getAddress(),
    ModularCompliance: await modularCompliance.getAddress(),
    AllowAllModule: await allowAllModule.getAddress(),
    SpvPaymentVault: vaultAddress,
    OrderSettlement: await settlement.getAddress(),
  };

  const written = writeAddresses(chainKey, {
    chainId: Number(chainId),
    deployer: admin,
    deployedAt: new Date().toISOString(),
    deployBlock,
    contracts,
  });
  for (const name of [
    "ProjectToken",
    "VNDToken",
    "ProfitDistributor",
    "Redemption",
    "IdentityRegistry",
    "ModularCompliance",
    "AllowAllModule",
    "SpvPaymentVault",
    "OrderSettlement",
  ]) {
    await exportAbi(name);
  }

  console.log("\n=== ĐỊA CHỈ HỢP ĐỒNG ===");
  for (const [name, address] of Object.entries(contracts)) {
    console.log(`${name.padEnd(20)} ${address}`);
  }
  console.log(
    written
      ? `\nĐã ghi: ${path.relative(process.cwd(), ADDRESSES_FILE)}`
      : `\nĐịa chỉ không đổi, giữ nguyên ${path.relative(process.cwd(), ADDRESSES_FILE)}`,
  );
  console.log(`Đã ghi ABI đối chiếu: ${path.relative(process.cwd(), GENERATED_ABI_DIR)}/`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
