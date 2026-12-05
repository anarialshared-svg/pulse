// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// Pulse merchant payments with escrow.
///
/// Flow: the merchant creates a request -> the customer pays and the tokens are
/// HELD in this contract -> the merchant marks it shipped -> the customer confirms
/// delivery (or the merchant claims after the release delay) -> the merchant is paid.
/// Before release the merchant can refund (fully or partly) and the customer can
/// open a dispute, which the owner (Pulse admin) settles.
contract PulsePayments is Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // Numbers 0-2 keep their old meaning so older notes stay correct.
    enum Status { Pending, Paid, Refunded, Shipped, Released, Cancelled, Disputed }

    struct Payment {
        uint256 id;
        address merchant;
        address customer;
        uint256 amount;       // what the customer pays
        Status status;
        uint256 createdAt;
        uint256 paidAt;
        uint256 expiresAt;    // 0 = never expires
        uint256 shippedAt;
        uint256 claimableAt;  // after this, the merchant can claim without the customer
        uint256 releasedAt;
        uint256 refunded;     // total refunded to the customer so far
        uint256 merchantNet;  // what the merchant kept (after fee and later refunds)
        uint256 feeBps;       // platform fee locked when the request was created
        string description;
    }

    uint256 public constant MAX_FEE_BPS = 500;            // 5%
    uint256 public constant MAX_DESCRIPTION = 200;        // bytes
    uint256 public constant MIN_RELEASE_DELAY = 1 minutes;
    uint256 public constant MAX_RELEASE_DELAY = 30 days;

    IERC20 public immutable token;
    mapping(address => string) public merchantNames;

    uint256 public feeBps;            // fee for new requests, in basis points (100 = 1%)
    address public feeRecipient;
    uint256 public releaseDelay;      // time after shipping before the merchant can claim

    uint256 private lastId;
    mapping(uint256 => Payment) private payments;
    mapping(address => uint256[]) private merchantPayments;
    mapping(address => uint256[]) private customerPayments;

    event MerchantRegistered(address indexed merchant, string name);
    event MerchantRenamed(address indexed merchant, string name);
    event PaymentCreated(uint256 indexed id, address indexed merchant, uint256 amount);
    event PaymentPaid(uint256 indexed id, address indexed customer, uint256 amount);
    event PaymentRefunded(uint256 indexed id, address indexed customer, uint256 amount);
    event PaymentCancelled(uint256 indexed id);
    event PaymentShipped(uint256 indexed id, uint256 claimableAt);
    event PaymentReleased(uint256 indexed id, address indexed merchant, uint256 merchantAmount, uint256 fee);
    event DisputeOpened(uint256 indexed id, address indexed customer);
    event DisputeResolved(uint256 indexed id, bool refundedToCustomer);
    event FeeChanged(uint256 feeBps, address recipient);
    event ReleaseDelayChanged(uint256 releaseDelay);

    error EmptyName();
    error AlreadyRegistered();
    error NotRegistered();
    error ZeroAmount();
    error DescriptionTooLong();
    error UnknownPayment();
    error NotPending();
    error NotPaid();
    error NotPaymentMerchant();
    error NotPaymentCustomer();
    error Expired();
    error MerchantCannotPay();
    error NotInEscrow();
    error NotShipped();
    error TooEarly();
    error TooLate();
    error RefundTooLarge();
    error NotDisputed();
    error FeeTooHigh();
    error BadDelay();
    error ZeroAddress();

    constructor(address tokenAddress, uint256 releaseDelay_) Ownable(msg.sender) {
        if (tokenAddress == address(0)) revert ZeroAddress();
        token = IERC20(tokenAddress);
        feeRecipient = msg.sender;
        _setReleaseDelay(releaseDelay_);
    }

    // ---------------------------------------------------------------- merchants

    function registerMerchant(string calldata name) external whenNotPaused {
        if (bytes(name).length == 0) revert EmptyName();
        if (isRegistered(msg.sender)) revert AlreadyRegistered();

        merchantNames[msg.sender] = name;
        emit MerchantRegistered(msg.sender, name);
    }

    function updateMerchantName(string calldata name) external {
        if (bytes(name).length == 0) revert EmptyName();
        if (!isRegistered(msg.sender)) revert NotRegistered();

        merchantNames[msg.sender] = name;
        emit MerchantRenamed(msg.sender, name);
    }

    function isRegistered(address wallet) public view returns (bool) {
        return bytes(merchantNames[wallet]).length > 0;
    }

    // ---------------------------------------------------------------- requests

    /// @param expiresIn seconds until the request stops accepting payment (0 = never)
    function createPayment(uint256 amount, string calldata description, uint256 expiresIn)
        external
        whenNotPaused
        returns (uint256 id)
    {
        if (!isRegistered(msg.sender)) revert NotRegistered();
        if (amount == 0) revert ZeroAmount();
        if (bytes(description).length > MAX_DESCRIPTION) revert DescriptionTooLong();

        id = ++lastId;
        Payment storage p = payments[id];
        p.id = id;
        p.merchant = msg.sender;
        p.amount = amount;
        p.status = Status.Pending;
        p.createdAt = block.timestamp;
        p.expiresAt = expiresIn == 0 ? 0 : block.timestamp + expiresIn;
        p.feeBps = feeBps;
        p.description = description;

        merchantPayments[msg.sender].push(id);
        emit PaymentCreated(id, msg.sender, amount);
    }

    /// The merchant withdraws an unpaid request.
    function cancel(uint256 id) external {
        Payment storage p = _find(id);
        if (msg.sender != p.merchant) revert NotPaymentMerchant();
        if (p.status != Status.Pending) revert NotPending();

        p.status = Status.Cancelled;
        emit PaymentCancelled(id);
    }

    // ---------------------------------------------------------------- paying

    /// Pay after approving the token. The tokens are held here until release.
    function pay(uint256 id) external whenNotPaused nonReentrant {
        _pay(id);
    }

    /// Pay with a permit signature instead of an approve transaction (one transaction).
    function payWithPermit(uint256 id, uint256 deadline, uint8 v, bytes32 r, bytes32 s)
        external
        whenNotPaused
        nonReentrant
    {
        Payment storage p = _find(id);
        // If someone already used this signature, the allowance is in place and
        // pay still works, so a failed permit is not fatal.
        try IERC20Permit(address(token)).permit(msg.sender, address(this), p.amount, deadline, v, r, s) {} catch {}
        _pay(id);
    }

    function _pay(uint256 id) private {
        Payment storage p = _find(id);
        if (p.status != Status.Pending) revert NotPending();
        if (p.expiresAt != 0 && block.timestamp > p.expiresAt) revert Expired();
        if (msg.sender == p.merchant) revert MerchantCannotPay();

        // Update the record before moving tokens (checks-effects-interactions)
        p.status = Status.Paid;
        p.customer = msg.sender;
        p.paidAt = block.timestamp;
        customerPayments[msg.sender].push(id);
        emit PaymentPaid(id, msg.sender, p.amount);

        token.safeTransferFrom(msg.sender, address(this), p.amount);
    }

    // ---------------------------------------------------------------- escrow

    /// The merchant says the order has been sent. Starts the release countdown.
    function markShipped(uint256 id) external {
        Payment storage p = _find(id);
        if (msg.sender != p.merchant) revert NotPaymentMerchant();
        if (p.status != Status.Paid) revert NotPaid();

        p.status = Status.Shipped;
        p.shippedAt = block.timestamp;
        p.claimableAt = block.timestamp + releaseDelay;
        emit PaymentShipped(id, p.claimableAt);
    }

    /// The customer confirms they received the order. Pays the merchant.
    function confirmDelivery(uint256 id) external nonReentrant {
        Payment storage p = _find(id);
        if (msg.sender != p.customer) revert NotPaymentCustomer();
        if (p.status != Status.Paid && p.status != Status.Shipped) revert NotInEscrow();
        _release(p);
    }

    /// The customer didn't respond in time after shipping: the merchant collects.
    function claimAfterTimeout(uint256 id) external nonReentrant {
        Payment storage p = _find(id);
        if (msg.sender != p.merchant) revert NotPaymentMerchant();
        if (p.status != Status.Shipped) revert NotShipped();
        if (block.timestamp < p.claimableAt) revert TooEarly();
        _release(p);
    }

    /// The customer reports a problem before the money is released.
    function openDispute(uint256 id) external {
        Payment storage p = _find(id);
        if (msg.sender != p.customer) revert NotPaymentCustomer();
        if (p.status == Status.Paid) {
            // fine: not shipped yet
        } else if (p.status == Status.Shipped) {
            if (block.timestamp >= p.claimableAt) revert TooLate();
        } else {
            revert NotInEscrow();
        }

        p.status = Status.Disputed;
        emit DisputeOpened(id, msg.sender);
    }

    /// The Pulse admin settles a dispute: refund the customer or pay the merchant.
    function resolveDispute(uint256 id, bool refundCustomer) external onlyOwner nonReentrant {
        Payment storage p = _find(id);
        if (p.status != Status.Disputed) revert NotDisputed();

        emit DisputeResolved(id, refundCustomer);
        if (refundCustomer) {
            uint256 held = p.amount - p.refunded;
            p.refunded = p.amount;
            p.status = Status.Refunded;
            emit PaymentRefunded(id, p.customer, held);
            token.safeTransfer(p.customer, held);
        } else {
            _release(p);
        }
    }

    // ---------------------------------------------------------------- refunds

    /// The merchant refunds all or part of a payment.
    /// Before release the money comes out of escrow (no approval needed).
    /// After release it comes from the merchant's wallet (approve first).
    function refund(uint256 id, uint256 amount) external nonReentrant {
        Payment storage p = _find(id);
        if (msg.sender != p.merchant) revert NotPaymentMerchant();
        if (amount == 0) revert ZeroAmount();
        if (amount > p.amount - p.refunded) revert RefundTooLarge();

        bool inEscrow = _inEscrow(p.status);
        if (!inEscrow && p.status != Status.Released) revert NotPaid();

        p.refunded += amount;
        if (p.refunded == p.amount) p.status = Status.Refunded;
        if (!inEscrow) p.merchantNet = p.merchantNet > amount ? p.merchantNet - amount : 0;
        emit PaymentRefunded(id, p.customer, amount);

        if (inEscrow) token.safeTransfer(p.customer, amount);
        else token.safeTransferFrom(msg.sender, p.customer, amount);
    }

    // ---------------------------------------------------------------- admin

    function setFee(uint256 newFeeBps, address recipient) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh();
        if (recipient == address(0)) revert ZeroAddress();
        feeBps = newFeeBps;
        feeRecipient = recipient;
        emit FeeChanged(newFeeBps, recipient);
    }

    function setReleaseDelay(uint256 newDelay) external onlyOwner {
        _setReleaseDelay(newDelay);
    }

    /// Emergency stop: blocks new registrations, requests and payments.
    /// Money already in escrow can still be released or refunded.
    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    // ---------------------------------------------------------------- reading

    function getPayment(uint256 id) external view returns (Payment memory) {
        return _find(id);
    }

    /// Number of requests created so far (IDs run from 1 to this number).
    function paymentCount() external view returns (uint256) {
        return lastId;
    }

    function getMerchantPayments(address merchant) external view returns (uint256[] memory) {
        return merchantPayments[merchant];
    }

    function getCustomerPayments(address customer) external view returns (uint256[] memory) {
        return customerPayments[customer];
    }

    // ---------------------------------------------------------------- internal

    function _release(Payment storage p) private {
        uint256 held = p.amount - p.refunded;
        uint256 fee = (held * p.feeBps) / 10_000;
        uint256 toMerchant = held - fee;

        p.status = Status.Released;
        p.releasedAt = block.timestamp;
        p.merchantNet = toMerchant;
        emit PaymentReleased(p.id, p.merchant, toMerchant, fee);

        if (fee > 0) token.safeTransfer(feeRecipient, fee);
        token.safeTransfer(p.merchant, toMerchant);
    }

    function _inEscrow(Status s) private pure returns (bool) {
        return s == Status.Paid || s == Status.Shipped || s == Status.Disputed;
    }

    function _setReleaseDelay(uint256 newDelay) private {
        if (newDelay < MIN_RELEASE_DELAY || newDelay > MAX_RELEASE_DELAY) revert BadDelay();
        releaseDelay = newDelay;
        emit ReleaseDelayChanged(newDelay);
    }

    function _find(uint256 id) private view returns (Payment storage p) {
        p = payments[id];
        if (p.merchant == address(0)) revert UnknownPayment();
    }
}
