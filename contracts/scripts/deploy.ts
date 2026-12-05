import { network } from "hardhat";
import { mkdir, writeFile } from "node:fs/promises";

const { ethers } = await network.create();

// How long after "Mark as shipped" the merchant must wait before claiming
// without the customer's confirmation. Default 7 days.
// For a live demo, deploy with a short delay, e.g. RELEASE_DELAY=300 (5 minutes).
const releaseDelay = Number(process.env.RELEASE_DELAY ?? 7 * 24 * 60 * 60);

const token = await ethers.deployContract("PulseUSD");
await token.waitForDeployment();

const payments = await ethers.deployContract("PulsePayments", [await token.getAddress(), releaseDelay]);
await payments.waitForDeployment();

const { chainId } = await ethers.provider.getNetwork();
const block = await ethers.provider.getBlockNumber();

const deployment = {
  chainId: Number(chainId),
  deployBlock: block,
  token: {
    address: await token.getAddress(),
    abi: JSON.parse(token.interface.formatJson()),
  },
  payments: {
    address: await payments.getAddress(),
    abi: JSON.parse(payments.interface.formatJson()),
  },
};

const dir = "../frontend/src/shared";
await mkdir(dir, { recursive: true });
await writeFile(`${dir}/deployment.json`, JSON.stringify(deployment, null, 2));

console.log("pUSD:", deployment.token.address);
console.log("PulsePayments:", deployment.payments.address);
console.log("Release delay (seconds):", releaseDelay);
console.log("\nVerify on Etherscan (wait a minute first):");
console.log(`  npx hardhat verify --network sepolia ${deployment.token.address}`);
console.log(`  npx hardhat verify --network sepolia ${deployment.payments.address} ${deployment.token.address} ${releaseDelay}`);
