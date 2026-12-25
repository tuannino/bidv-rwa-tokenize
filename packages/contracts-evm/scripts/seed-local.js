const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

const SHARED_DIR = path.resolve(__dirname, "../../shared/src");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(SHARED_DIR, name), "utf8"));

async function main() {
  const { wallets } = readJson("sample-wallets.json");
  const contracts = readJson("addresses.json").chains["hardhat-local"].contracts;
  const registry = await ethers.getContractAt("IdentityRegistry", contracts.IdentityRegistry);

  const pending = [];
  for (const [account, wallet] of Object.entries(wallets)) {
    if (await registry.isVerified(wallet)) console.log(`${account} ${wallet} đã xác minh`);
    else pending.push([account, wallet]);
  }
  if (pending.length > 0) {
    await (
      await registry.batchRegisterIdentity(
        pending.map(([, wallet]) => wallet),
        pending.map(() => 704),
      )
    ).wait();
    for (const [account, wallet] of pending) console.log(`${account} ${wallet} vừa xác minh`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
