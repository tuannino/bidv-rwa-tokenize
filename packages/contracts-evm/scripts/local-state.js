const fs = require("fs");
const path = require("path");
const { ethers, artifacts } = require("hardhat");

const ADDRESSES_FILE = path.resolve(__dirname, "../../shared/src/addresses.json");

async function maskedOnchainCode(name, code) {
  const artifact = await artifacts.readArtifact(name);
  const buildInfo = await artifacts.getBuildInfo(`${artifact.sourceName}:${artifact.contractName}`);
  const refs =
    buildInfo.output.contracts[artifact.sourceName][artifact.contractName].evm.deployedBytecode
      .immutableReferences ?? {};
  let hex = code.slice(2).toLowerCase();
  for (const { start, length } of Object.values(refs).flat()) {
    hex = hex.slice(0, start * 2) + "0".repeat(length * 2) + hex.slice((start + length) * 2);
  }
  return { onchain: hex, compiled: artifact.deployedBytecode.slice(2).toLowerCase() };
}

async function main() {
  const book = JSON.parse(fs.readFileSync(ADDRESSES_FILE, "utf8"));
  const contracts = book.chains?.["hardhat-local"]?.contracts ?? {};
  const problems = [];
  let present = 0;

  for (const [name, address] of Object.entries(contracts)) {
    const code = await ethers.provider.getCode(address);
    if (code === "0x") {
      problems.push(`${name} chưa có ở ${address}`);
      continue;
    }
    present += 1;
    const { onchain, compiled } = await maskedOnchainCode(name, code);
    if (onchain !== compiled) problems.push(`${name} ở ${address} lệch bản biên dịch hiện tại`);
  }

  if (problems.length === 0 && present > 0) {
    console.log("Hợp đồng đã có và khớp bản biên dịch hiện tại.");
    return;
  }
  const block = await ethers.provider.getBlockNumber();
  if (present === 0 && block === 0) {
    console.log("Nút mới, chưa có hợp đồng.");
    process.exitCode = 10;
    return;
  }
  if (present === 0) problems.push(`nút đã có ${block} khối, triển khai lên đó sẽ ra địa chỉ khác`);
  for (const problem of problems) console.log(`  - ${problem}`);
  process.exitCode = 20;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
