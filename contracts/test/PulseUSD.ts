import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

describe("PulseUSD", function () {
  it("mints test tokens to a wallet", async function () {
    const [user] = await ethers.getSigners();
    const token = await ethers.deployContract("PulseUSD");

    await token.mint(user.address, ethers.parseUnits("100", 18));

    expect(await token.balanceOf(user.address)).to.equal(
      ethers.parseUnits("100", 18)
    );
  });

  it("limits a single mint to 10,000 pUSD", async function () {
    const [user] = await ethers.getSigners();
    const token = await ethers.deployContract("PulseUSD");

    await expect(token.mint(user.address, ethers.parseUnits("10001", 18)))
      .to.be.revertedWithCustomError(token, "MintTooLarge");
  });

  it("supports permit (EIP-2612)", async function () {
    const token = await ethers.deployContract("PulseUSD");
    const [user] = await ethers.getSigners();
    expect(await token.nonces(user.address)).to.equal(0n);
  });
});
