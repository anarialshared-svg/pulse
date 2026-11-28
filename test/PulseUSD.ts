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
});
