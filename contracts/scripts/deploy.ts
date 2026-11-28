import { network } from "hardhat";
import { mkdir, writeFile } from "node:fs/promises";

const { ethers } = await network.create();

const token = await ethers.deployContract("PulseUSD");
await token.waitForDeployment();

const payments = await ethers.deployContract("PulsePayments", [await token.getAddress()]);
await payments.waitForDeployment();

const { chainId } = await ethers.provider.getNetwork();

const deployment = {
  chainId: Number(chainId),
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
