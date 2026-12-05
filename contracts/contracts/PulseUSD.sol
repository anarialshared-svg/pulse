// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

/// Test token for Pulse. Anyone can mint it, so it's for testing only.
/// ERC20Permit (EIP-2612) lets a customer approve with a free signature
/// instead of a separate approve transaction, so paying needs one transaction.
contract PulseUSD is ERC20, ERC20Permit {
    /// Most a wallet can mint in one call (keeps the test faucet sensible).
    uint256 public constant MAX_MINT = 10_000 * 10 ** 18;

    error MintTooLarge();

    constructor() ERC20("Pulse USD", "pUSD") ERC20Permit("Pulse USD") {}

    function mint(address to, uint256 amount) external {
        if (amount > MAX_MINT) revert MintTooLarge();
        _mint(to, amount);
    }
}
