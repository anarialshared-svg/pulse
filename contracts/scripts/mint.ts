import { network } from "hardhat";
import { readFile } from "node:fs/promises";

const { ethers } = await network.create();
const deployment = JSON.parse(await readFile("../frontend/src/shared/deployment.json", "utf8"));

const to = process.env.MINT_TO;
if (!to) throw new Error("Set MINT_TO to a wallet address");

const token = await ethers.getContractAt("PulseUSD", deployment.token.address);
const tx = await token.mint(to, ethers.parseUnits("1000", 18));
await tx.wait();

console.log("Minted 1000 pUSD to", to);
