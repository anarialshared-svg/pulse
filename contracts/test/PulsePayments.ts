import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

describe("PulsePayments", function () {
  const amount = ethers.parseUnits("25", 18);

  async function setup() {
    const [merchant, customer, stranger] = await ethers.getSigners();
    const token = await ethers.deployContract("PulseUSD");
    const pulse = await ethers.deployContract("PulsePayments", [await token.getAddress()]);
    await token.mint(customer.address, amount);
    await pulse.registerMerchant("Test Shop");
    await pulse.createPayment(amount);
    return { merchant, customer, stranger, token, pulse };
  }

  async function paid() {
    const s = await setup();
    await s.token.connect(s.customer).approve(await s.pulse.getAddress(), amount);
    await s.pulse.connect(s.customer).pay(1);
    return s;
  }

  it("registers a merchant only once", async function () {
    const { merchant, pulse } = await setup();
    expect(await pulse.isRegistered(merchant.address)).to.equal(true);
    await expect(pulse.registerMerchant("Again")).to.be.revertedWithCustomError(pulse, "AlreadyRegistered");
  });

  it("rejects invalid payment requests", async function () {
    const { stranger, pulse } = await setup();
    await expect(pulse.connect(stranger).createPayment(amount)).to.be.revertedWithCustomError(pulse, "NotRegistered");
    await expect(pulse.createPayment(0)).to.be.revertedWithCustomError(pulse, "ZeroAmount");
    await expect(pulse.getPayment(99)).to.be.revertedWithCustomError(pulse, "UnknownPayment");
  });

  it("sends tokens straight to the merchant", async function () {
    const { merchant, customer, token, pulse } = await paid();
    expect(await token.balanceOf(merchant.address)).to.equal(amount);
    expect(await token.balanceOf(customer.address)).to.equal(0n);
    expect((await pulse.getPayment(1)).status).to.equal(1n);
  });

  it("cannot be paid twice", async function () {
    const { customer, pulse } = await paid();
    await expect(pulse.connect(customer).pay(1)).to.be.revertedWithCustomError(pulse, "NotPending");
  });

  it("stays pending if the token was not approved", async function () {
    const { customer, token, pulse } = await setup();
    await expect(pulse.connect(customer).pay(1)).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
    expect((await pulse.getPayment(1)).status).to.equal(0n);
  });

  it("lets only the merchant refund, once", async function () {
    const { customer, stranger, token, pulse } = await paid();
    await expect(pulse.connect(stranger).refund(1)).to.be.revertedWithCustomError(pulse, "NotPaymentMerchant");

    await token.approve(await pulse.getAddress(), amount);
    await expect(pulse.refund(1)).to.emit(pulse, "PaymentRefunded").withArgs(1n, customer.address, amount);

    expect(await token.balanceOf(customer.address)).to.equal(amount);
    await expect(pulse.refund(1)).to.be.revertedWithCustomError(pulse, "NotPaid");
  });
});
