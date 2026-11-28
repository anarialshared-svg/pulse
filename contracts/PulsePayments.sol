// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract PulsePayments {
    using SafeERC20 for IERC20;

    enum Status { Pending, Paid, Refunded }

    struct Payment {
        uint256 id;
        address merchant;
        address customer;
        uint256 amount;
        Status status;
        uint256 createdAt;
        uint256 paidAt;
    }

    IERC20 public immutable token;
    mapping(address => string) public merchantNames;

    uint256 private lastId;
    mapping(uint256 => Payment) private payments;
    mapping(address => uint256[]) private merchantPayments;

    event MerchantRegistered(address indexed merchant, string name);
    event PaymentCreated(uint256 indexed id, address indexed merchant, uint256 amount);
    event PaymentPaid(uint256 indexed id, address indexed customer, uint256 amount);
    event PaymentRefunded(uint256 indexed id, address indexed customer, uint256 amount);

    error EmptyName();
    error AlreadyRegistered();
    error NotRegistered();
    error ZeroAmount();
    error UnknownPayment();
    error NotPending();
    error NotPaid();
    error NotPaymentMerchant();

    constructor(address tokenAddress) {
        token = IERC20(tokenAddress);
    }

    function registerMerchant(string calldata name) external {
        if (bytes(name).length == 0) revert EmptyName();
        if (isRegistered(msg.sender)) revert AlreadyRegistered();

        merchantNames[msg.sender] = name;
        emit MerchantRegistered(msg.sender, name);
    }

    function isRegistered(address wallet) public view returns (bool) {
        return bytes(merchantNames[wallet]).length > 0;
    }

    function createPayment(uint256 amount) external returns (uint256 id) {
        if (!isRegistered(msg.sender)) revert NotRegistered();
        if (amount == 0) revert ZeroAmount();

        id = ++lastId;
        payments[id] = Payment(id, msg.sender, address(0), amount, Status.Pending, block.timestamp, 0);
        merchantPayments[msg.sender].push(id);
        emit PaymentCreated(id, msg.sender, amount);
    }

    function pay(uint256 id) external {
        Payment storage p = _find(id);
        if (p.status != Status.Pending) revert NotPending();

        // Update the record before moving tokens (prevents reentrancy)
        p.status = Status.Paid;
        p.customer = msg.sender;
        p.paidAt = block.timestamp;
        emit PaymentPaid(id, msg.sender, p.amount);

        token.safeTransferFrom(msg.sender, p.merchant, p.amount);
    }

    function refund(uint256 id) external {
        Payment storage p = _find(id);
        if (msg.sender != p.merchant) revert NotPaymentMerchant();
        if (p.status != Status.Paid) revert NotPaid();

        p.status = Status.Refunded;
        emit PaymentRefunded(id, p.customer, p.amount);

        token.safeTransferFrom(msg.sender, p.customer, p.amount);
    }

    function getPayment(uint256 id) external view returns (Payment memory) {
        return _find(id);
    }

    function getMerchantPayments(address merchant) external view returns (uint256[] memory) {
        return merchantPayments[merchant];
    }

    function _find(uint256 id) private view returns (Payment storage p) {
        p = payments[id];
        if (p.merchant == address(0)) revert UnknownPayment();
    }
}
