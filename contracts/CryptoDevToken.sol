// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract CryptoDevToken is ERC20 {
    uint256 public constant INITIAL_SUPPLY = 10000 * 10**18;

    constructor() ERC20("CryptoDev Token", "CD") {
        _mint(msg.sender, INITIAL_SUPPLY);
    }
}
