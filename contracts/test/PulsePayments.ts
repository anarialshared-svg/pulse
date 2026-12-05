import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const DAY = 24 * 60 * 60;
const RELEASE_DELAY = 7 * DAY;

describe("PulsePayments", function () {
  const amount = ethers.parseUnits("25", 18);

  async function setup() {
    const [owner, merchant, customer, stranger] = await ethers.getSigners();
    const token = await ethers.deployContract("PulseUSD");
    const pulse = await ethers.deployContract("PulsePayments", [await token.getAddress(), RELEASE_DELAY]);
    await token.mint(customer.address, amount);
    await pulse.connect(merchant).registerMerchant("Test Shop");
    await pulse.connect(merchant).createPayment(amount, "2x chairs", 0);
    return { owner, merchant, customer, stranger, token, pulse };
  }

  async function paid() {
    const s = await setup();
    await s.token.connect(s.customer).approve(await s.pulse.getAddress(), amount);
    await s.pulse.connect(s.customer).pay(1);
    return s;
  }

  async function shipped() {
    const s = await paid();
    await s.pulse.connect(s.merchant).markShipped(1);
    return s;
  }

  describe("merchants and requests", function () {
    it("registers a merchant only once and allows renaming", async function () {
      const { merchant, pulse } = await setup();
      expect(await pulse.isRegistered(merchant.address)).to.equal(true);
      await expect(pulse.connect(merchant).registerMerchant("Again")).to.be.revertedWithCustomError(pulse, "AlreadyRegistered");
      await pulse.connect(merchant).updateMerchantName("New Name");
      expect(await pulse.merchantNames(merchant.address)).to.equal("New Name");
    });

    it("rejects invalid payment requests", async function () {
      const { merchant, stranger, pulse } = await setup();
      await expect(pulse.connect(stranger).createPayment(amount, "", 0)).to.be.revertedWithCustomError(pulse, "NotRegistered");
      await expect(pulse.connect(merchant).createPayment(0, "", 0)).to.be.revertedWithCustomError(pulse, "ZeroAmount");
      await expect(pulse.connect(merchant).createPayment(amount, "x".repeat(201), 0))
        .to.be.revertedWithCustomError(pulse, "DescriptionTooLong");
      await expect(pulse.getPayment(99)).to.be.revertedWithCustomError(pulse, "UnknownPayment");
    });

    it("stores the description and counts requests", async function () {
      const { pulse } = await setup();
      expect((await pulse.getPayment(1)).description).to.equal("2x chairs");
      expect(await pulse.paymentCount()).to.equal(1n);
    });

    it("lets the merchant cancel an unpaid request", async function () {
      const { merchant, customer, stranger, token, pulse } = await setup();
      await expect(pulse.connect(stranger).cancel(1)).to.be.revertedWithCustomError(pulse, "NotPaymentMerchant");
      await expect(pulse.connect(merchant).cancel(1)).to.emit(pulse, "PaymentCancelled").withArgs(1n);
      expect((await pulse.getPayment(1)).status).to.equal(5n);
      await token.connect(customer).approve(await pulse.getAddress(), amount);
      await expect(pulse.connect(customer).pay(1)).to.be.revertedWithCustomError(pulse, "NotPending");
    });

    it("refuses payment after the request expires", async function () {
      const { merchant, customer, token, pulse } = await setup();
      await pulse.connect(merchant).createPayment(amount, "", 60 * 60); // id 2, 1 hour
      await token.connect(customer).approve(await pulse.getAddress(), amount);
      await networkHelpers.time.increase(2 * 60 * 60);
      await expect(pulse.connect(customer).pay(2)).to.be.revertedWithCustomError(pulse, "Expired");
      await pulse.connect(customer).pay(1); // no expiry: still fine
    });
  });

  describe("paying", function () {
    it("holds the tokens in escrow", async function () {
      const { merchant, customer, token, pulse } = await paid();
      expect(await token.balanceOf(await pulse.getAddress())).to.equal(amount);
      expect(await token.balanceOf(merchant.address)).to.equal(0n);
      expect(await token.balanceOf(customer.address)).to.equal(0n);
      expect((await pulse.getPayment(1)).status).to.equal(1n);
      expect(await pulse.getCustomerPayments(customer.address)).to.deep.equal([1n]);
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

    it("blocks the merchant from paying their own request", async function () {
      const { merchant, token, pulse } = await setup();
      await token.mint(merchant.address, amount);
      await token.connect(merchant).approve(await pulse.getAddress(), amount);
      await expect(pulse.connect(merchant).pay(1)).to.be.revertedWithCustomError(pulse, "MerchantCannotPay");
    });

    it("pays in one transaction with a permit signature", async function () {
      const { customer, token, pulse } = await setup();
      const pulseAddress = await pulse.getAddress();
      const deadline = (await networkHelpers.time.latest()) + 3600;
      const { chainId } = await ethers.provider.getNetwork();
      const signature = await customer.signTypedData(
        { name: "Pulse USD", version: "1", chainId, verifyingContract: await token.getAddress() },
        {
          Permit: [
            { name: "owner", type: "address" },
            { name: "spender", type: "address" },
            { name: "value", type: "uint256" },
            { name: "nonce", type: "uint256" },
            { name: "deadline", type: "uint256" },
          ],
        },
        { owner: customer.address, spender: pulseAddress, value: amount, nonce: await token.nonces(customer.address), deadline },
      );
      const { v, r, s } = ethers.Signature.from(signature);
      await expect(pulse.connect(customer).payWithPermit(1, deadline, v, r, s))
        .to.emit(pulse, "PaymentPaid").withArgs(1n, customer.address, amount);
      expect(await token.balanceOf(pulseAddress)).to.equal(amount);
    });
  });

  describe("escrow", function () {
    it("pays the merchant when the customer confirms delivery", async function () {
      const { merchant, customer, stranger, token, pulse } = await shipped();
      await expect(pulse.connect(stranger).confirmDelivery(1)).to.be.revertedWithCustomError(pulse, "NotPaymentCustomer");
      await expect(pulse.connect(customer).confirmDelivery(1))
        .to.emit(pulse, "PaymentReleased").withArgs(1n, merchant.address, amount, 0n);
      expect(await token.balanceOf(merchant.address)).to.equal(amount);
      const p = await pulse.getPayment(1);
      expect(p.status).to.equal(4n);
      expect(p.merchantNet).to.equal(amount);
    });

    it("lets the customer confirm even before shipping is marked", async function () {
      const { customer, pulse } = await paid();
      await pulse.connect(customer).confirmDelivery(1);
      expect((await pulse.getPayment(1)).status).to.equal(4n);
    });

    it("only lets the merchant mark shipped, once", async function () {
      const { merchant, stranger, pulse } = await paid();
      await expect(pulse.connect(stranger).markShipped(1)).to.be.revertedWithCustomError(pulse, "NotPaymentMerchant");
      await pulse.connect(merchant).markShipped(1);
      expect((await pulse.getPayment(1)).status).to.equal(3n);
      await expect(pulse.connect(merchant).markShipped(1)).to.be.revertedWithCustomError(pulse, "NotPaid");
    });

    it("lets the merchant claim only after the release delay", async function () {
      const { merchant, token, pulse } = await shipped();
      await expect(pulse.connect(merchant).claimAfterTimeout(1)).to.be.revertedWithCustomError(pulse, "TooEarly");
      await networkHelpers.time.increase(RELEASE_DELAY);
      await pulse.connect(merchant).claimAfterTimeout(1);
      expect(await token.balanceOf(merchant.address)).to.equal(amount);
    });

    it("can't claim a payment that was never marked shipped", async function () {
      const { merchant, pulse } = await paid();
      await networkHelpers.time.increase(RELEASE_DELAY * 2);
      await expect(pulse.connect(merchant).claimAfterTimeout(1)).to.be.revertedWithCustomError(pulse, "NotShipped");
    });

    it("takes the platform fee locked at creation", async function () {
      const { owner, merchant, customer, token, pulse } = await setup();
      await pulse.setFee(100, owner.address); // 1%, for new requests only
      await pulse.connect(merchant).createPayment(amount, "", 0); // id 2 with fee
      await token.mint(customer.address, amount);
      await token.connect(customer).approve(await pulse.getAddress(), amount * 2n);
      await pulse.connect(customer).pay(1);
      await pulse.connect(customer).pay(2);
      await pulse.connect(customer).confirmDelivery(1);
      await pulse.connect(customer).confirmDelivery(2);
      const fee = amount / 100n;
      expect(await token.balanceOf(owner.address)).to.equal(fee);
      expect(await token.balanceOf(merchant.address)).to.equal(amount * 2n - fee);
      await expect(pulse.setFee(501, owner.address)).to.be.revertedWithCustomError(pulse, "FeeTooHigh");
    });
  });

  describe("disputes", function () {
    it("lets the admin refund the customer", async function () {
      const { customer, token, pulse } = await shipped();
      await expect(pulse.connect(customer).openDispute(1)).to.emit(pulse, "DisputeOpened");
      expect((await pulse.getPayment(1)).status).to.equal(6n);
      await pulse.resolveDispute(1, true);
      expect(await token.balanceOf(customer.address)).to.equal(amount);
      expect((await pulse.getPayment(1)).status).to.equal(2n);
    });

    it("lets the admin pay the merchant", async function () {
      const { merchant, customer, token, pulse } = await paid();
      await pulse.connect(customer).openDispute(1);
      await pulse.resolveDispute(1, false);
      expect(await token.balanceOf(merchant.address)).to.equal(amount);
    });

    it("stops the merchant claiming while disputed, and only the owner resolves", async function () {
      const { merchant, customer, stranger, pulse } = await shipped();
      await pulse.connect(customer).openDispute(1);
      await networkHelpers.time.increase(RELEASE_DELAY);
      await expect(pulse.connect(merchant).claimAfterTimeout(1)).to.be.revertedWithCustomError(pulse, "NotShipped");
      await expect(pulse.connect(stranger).resolveDispute(1, true))
        .to.be.revertedWithCustomError(pulse, "OwnableUnauthorizedAccount");
    });

    it("can't be opened after the release delay has passed", async function () {
      const { customer, pulse } = await shipped();
      await networkHelpers.time.increase(RELEASE_DELAY);
      await expect(pulse.connect(customer).openDispute(1)).to.be.revertedWithCustomError(pulse, "TooLate");
    });
  });

  describe("refunds", function () {
    it("refunds from escrow without approval, fully or partly", async function () {
      const { merchant, customer, stranger, token, pulse } = await paid();
      const part = ethers.parseUnits("5", 18);
      await expect(pulse.connect(stranger).refund(1, part)).to.be.revertedWithCustomError(pulse, "NotPaymentMerchant");
      await expect(pulse.connect(merchant).refund(1, part))
        .to.emit(pulse, "PaymentRefunded").withArgs(1n, customer.address, part);
      expect(await token.balanceOf(customer.address)).to.equal(part);
      expect((await pulse.getPayment(1)).status).to.equal(1n); // still held

      await expect(pulse.connect(merchant).refund(1, amount)).to.be.revertedWithCustomError(pulse, "RefundTooLarge");

      // Release pays the merchant what is left
      await pulse.connect(customer).confirmDelivery(1);
      expect(await token.balanceOf(merchant.address)).to.equal(amount - part);
    });

    it("refunds after release from the merchant's wallet", async function () {
      const { merchant, customer, token, pulse } = await paid();
      await pulse.connect(customer).confirmDelivery(1);
      await expect(pulse.connect(merchant).refund(1, amount))
        .to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
      await token.connect(merchant).approve(await pulse.getAddress(), amount);
      await pulse.connect(merchant).refund(1, amount);
      expect(await token.balanceOf(customer.address)).to.equal(amount);
      const p = await pulse.getPayment(1);
      expect(p.status).to.equal(2n);
      expect(p.merchantNet).to.equal(0n);
      await expect(pulse.connect(merchant).refund(1, 1n)).to.be.revertedWithCustomError(pulse, "RefundTooLarge");
    });

    it("can't refund an unpaid request", async function () {
      const { merchant, pulse } = await setup();
      await expect(pulse.connect(merchant).refund(1, amount)).to.be.revertedWithCustomError(pulse, "NotPaid");
    });
  });

  describe("admin", function () {
    it("pause blocks new payments but not releasing escrow", async function () {
      const { owner, merchant, customer, stranger, pulse } = await shipped();
      await expect(pulse.connect(stranger).pause()).to.be.revertedWithCustomError(pulse, "OwnableUnauthorizedAccount");
      await pulse.connect(owner).pause();
      await expect(pulse.connect(merchant).createPayment(amount, "", 0)).to.be.revertedWithCustomError(pulse, "EnforcedPause");
      await pulse.connect(customer).confirmDelivery(1); // still works
      await pulse.connect(owner).unpause();
      await pulse.connect(merchant).createPayment(amount, "", 0);
    });

    it("keeps the release delay within limits", async function () {
      const { pulse } = await setup();
      await expect(pulse.setReleaseDelay(10)).to.be.revertedWithCustomError(pulse, "BadDelay");
      await pulse.setReleaseDelay(300);
      expect(await pulse.releaseDelay()).to.equal(300n);
    });
  });
});
