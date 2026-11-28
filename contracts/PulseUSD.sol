// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// Test token for Pulse. Anyone can mint it, so it's for testing only.
contract PulseUSD is ERC20 {
    constructor() ERC20("Pulse USD", "pUSD") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
