const { ethers } = require("hardhat");

const KYC_TOPIC = 7n;
const CLAIM_SCHEME = 1n;
const ZERO = ethers.ZeroAddress;

async function deployFullSuite(signers, opts = {}) {
  const { deployer, tokenIssuer, claimIssuer } = signers;
  const name = opts.name || "Wind Power Token";
  const symbol = opts.symbol || "WPT";
  const decimals = opts.decimals ?? 0;

  const tokenImpl = await ethers.deployContract("Token", deployer);
  const ctrImpl = await ethers.deployContract("ClaimTopicsRegistry", deployer);
  const irImpl = await ethers.deployContract("IdentityRegistry", deployer);
  const irsImpl = await ethers.deployContract("IdentityRegistryStorage", deployer);
  const tirImpl = await ethers.deployContract("TrustedIssuersRegistry", deployer);
  const mcImpl = await ethers.deployContract("ModularCompliance", deployer);

  const trexIA = await ethers.deployContract(
    "TREXImplementationAuthority",
    [true, ZERO, ZERO],
    deployer
  );
  const version = { major: 4, minor: 1, patch: 6 };
  const contracts = {
    tokenImplementation: await tokenImpl.getAddress(),
    ctrImplementation: await ctrImpl.getAddress(),
    irImplementation: await irImpl.getAddress(),
    irsImplementation: await irsImpl.getAddress(),
    tirImplementation: await tirImpl.getAddress(),
    mcImplementation: await mcImpl.getAddress(),
  };
  await (await trexIA.connect(deployer).addAndUseTREXVersion(version, contracts)).wait();

  const identityImpl = await ethers.deployContract("Identity", [deployer.address, true], deployer);
  const idIA = await ethers.deployContract(
    "@onchain-id/solidity/contracts/proxy/ImplementationAuthority.sol:ImplementationAuthority",
    [await identityImpl.getAddress()],
    deployer
  );
  const idFactory = await ethers.deployContract("IdFactory", [await idIA.getAddress()], deployer);

  const trexFactory = await ethers.deployContract(
    "TREXFactory",
    [await trexIA.getAddress(), await idFactory.getAddress()],
    deployer
  );
  await (await trexIA.connect(deployer).setTREXFactory(await trexFactory.getAddress())).wait();
  await (await idFactory.connect(deployer).addTokenFactory(await trexFactory.getAddress())).wait();
  await (await idFactory.connect(deployer).transferOwnership(tokenIssuer.address)).wait();

  const claimIssuerContract = await ethers.deployContract("ClaimIssuer", [claimIssuer.address], deployer);

  const tokenDetails = {
    owner: tokenIssuer.address,
    name,
    symbol,
    decimals,
    irs: ZERO,
    ONCHAINID: ZERO,
    irAgents: [tokenIssuer.address],
    tokenAgents: [tokenIssuer.address],
    complianceModules: [],
    complianceSettings: [],
  };
  const claimDetails = {
    claimTopics: [KYC_TOPIC],
    issuers: [await claimIssuerContract.getAddress()],
    issuerClaims: [[KYC_TOPIC]],
  };

  const salt = "RWA-SOLAR-" + Date.now();
  const tx = await trexFactory.connect(deployer).deployTREXSuite(salt, tokenDetails, claimDetails);
  const receipt = await tx.wait();

  let tokenAddr;
  for (const log of receipt.logs) {
    try {
      const parsed = trexFactory.interface.parseLog(log);
      if (parsed && parsed.name === "TREXSuiteDeployed") {
        tokenAddr = parsed.args._token;
        break;
      }
    } catch (_) {}
  }
  if (!tokenAddr) throw new Error("Không đọc được địa chỉ token từ event TREXSuiteDeployed");

  const token = await ethers.getContractAt("Token", tokenAddr);
  const identityRegistry = await ethers.getContractAt("IdentityRegistry", await token.identityRegistry());
  const compliance = await ethers.getContractAt("ModularCompliance", await token.compliance());

  return {
    token,
    identityRegistry,
    compliance,
    idFactory,
    claimIssuerContract,
    trexFactory,
    trexIA,
    addresses: {
      token: tokenAddr,
      identityRegistry: await identityRegistry.getAddress(),
      compliance: await compliance.getAddress(),
      idFactory: await idFactory.getAddress(),
      claimIssuer: await claimIssuerContract.getAddress(),
      trexFactory: await trexFactory.getAddress(),
    },
  };
}

async function onboardInvestor(suite, agent, claimIssuerSigner, investor, country = 704 ) {
  const { idFactory, identityRegistry, claimIssuerContract } = suite;

  await (await idFactory.connect(agent).createIdentity(investor.address, "id-" + investor.address)).wait();
  const identityAddr = await idFactory.getIdentity(investor.address);
  const identity = await ethers.getContractAt("Identity", identityAddr);

  const data = ethers.hexlify(ethers.toUtf8Bytes("KYC-OK"));
  const dataHash = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(["address", "uint256", "bytes"], [identityAddr, KYC_TOPIC, data])
  );
  const signature = await claimIssuerSigner.signMessage(ethers.getBytes(dataHash));

  await (
    await identity
      .connect(investor)
      .addClaim(KYC_TOPIC, CLAIM_SCHEME, await claimIssuerContract.getAddress(), signature, data, "")
  ).wait();

  await (await identityRegistry.connect(agent).registerIdentity(investor.address, identityAddr, country)).wait();

  return identityAddr;
}

module.exports = { deployFullSuite, onboardInvestor, KYC_TOPIC, CLAIM_SCHEME };
