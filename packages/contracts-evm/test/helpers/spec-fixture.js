const { wptSupplyCap } = require("../../../shared/src/token-parameters.json");
const { ethers } = require("hardhat");

const EXPECTED_PROJECT_SYMBOL = "WPT";
const EXPECTED_PAYOUT_SYMBOL = "VNDB";

async function deploySpecFixture() {
  const [admin, investorA, investorB, outsider, reporter2] = await ethers.getSigners();

  const ProjectToken = await ethers.getContractFactory("ProjectToken");
  const project = await ProjectToken.deploy(
    "Wind Project Token",
    EXPECTED_PROJECT_SYMBOL,
    0,
    admin.address,
    wptSupplyCap
  );
  await project.waitForDeployment();

  const registry = await ethers.deployContract("IdentityRegistry", [admin.address]);
  const compliance = await ethers.deployContract("ModularCompliance", [admin.address]);
  const allowAllModule = await ethers.deployContract("AllowAllModule");
  await Promise.all([
    registry.waitForDeployment(),
    compliance.waitForDeployment(),
    allowAllModule.waitForDeployment(),
  ]);
  await project.setIdentityRegistry(await registry.getAddress());
  await project.setCompliance(await compliance.getAddress());
  await compliance.bindToken(await project.getAddress());
  await compliance.addModule(await allowAllModule.getAddress());

  const VNDToken = await ethers.getContractFactory("VNDToken");
  const payout = await VNDToken.deploy(admin.address);
  await payout.waitForDeployment();

  const EnergyOracle = await ethers.getContractFactory("EnergyOracle");
  const oracle = await EnergyOracle.deploy(admin.address);
  await oracle.waitForDeployment();

  const ProfitDistributorOracle = await ethers.getContractFactory("ProfitDistributorOracle");
  const distributor = await ProfitDistributorOracle.deploy(
    await project.getAddress(),
    await payout.getAddress(),
    await oracle.getAddress(),
    admin.address
  );
  await distributor.waitForDeployment();

  const RATE = 10000n;
  const Redemption = await ethers.getContractFactory("Redemption");
  const redemption = await Redemption.deploy(
    await project.getAddress(),
    await payout.getAddress(),
    RATE,
    admin.address
  );
  await redemption.waitForDeployment();

  await project.grantRole(await project.SNAPSHOT_ROLE(), await distributor.getAddress());

  return {
    admin, investorA, investorB, outsider, reporter2,
    project, registry, compliance, allowAllModule,
    payout, oracle, distributor, redemption,
    RATE,
    EXPECTED_PROJECT_SYMBOL,
    EXPECTED_PAYOUT_SYMBOL,
  };
}

async function whitelist(project, admin, wallets) {
  const registry = await ethers.getContractAt("IdentityRegistry", await project.identityRegistry());
  for (const w of wallets) {
    await registry.connect(admin).registerIdentity(w.address ?? w, 704);
  }
}

async function fundPayout(payout, admin, to, amount) {
  await payout.connect(admin).mint(to, amount);
}

module.exports = {
  deploySpecFixture,
  whitelist,
  fundPayout,
  EXPECTED_PROJECT_SYMBOL,
  EXPECTED_PAYOUT_SYMBOL,
};
