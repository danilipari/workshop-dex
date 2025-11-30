// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract DEXVault is Ownable {
    mapping(address => bool) public authorizedDEXs;

    event DEXAuthorized(address indexed dex);
    event DEXRevoked(address indexed dex);
    event EthDeposited(address indexed from, uint256 amount);
    event EthWithdrawn(address indexed to, uint256 amount);
    event TokensDeposited(address indexed token, address indexed from, uint256 amount);
    event TokensWithdrawn(address indexed token, address indexed to, uint256 amount);

    modifier onlyAuthorizedDEX() {
        require(authorizedDEXs[msg.sender], "Not authorized DEX");
        _;
    }

    constructor() Ownable(msg.sender) {}

    function authorizeDEX(address _dex) external onlyOwner {
        require(_dex != address(0), "Invalid DEX address");
        authorizedDEXs[_dex] = true;
        emit DEXAuthorized(_dex);
    }

    function revokeDEX(address _dex) external onlyOwner {
        authorizedDEXs[_dex] = false;
        emit DEXRevoked(_dex);
    }

    function depositEth() external payable onlyAuthorizedDEX {
        require(msg.value > 0, "Must send ETH");
        emit EthDeposited(msg.sender, msg.value);
    }

    function withdrawEth(address payable _to, uint256 _amount) external onlyAuthorizedDEX {
        require(_amount <= address(this).balance, "Insufficient ETH balance");
        _to.transfer(_amount);
        emit EthWithdrawn(_to, _amount);
    }

    function depositTokens(address _token, uint256 _amount) external onlyAuthorizedDEX {
        require(_amount > 0, "Must deposit tokens");
        IERC20(_token).transferFrom(msg.sender, address(this), _amount);
        emit TokensDeposited(_token, msg.sender, _amount);
    }

    function withdrawTokens(address _token, address _to, uint256 _amount) external onlyAuthorizedDEX {
        require(_amount <= IERC20(_token).balanceOf(address(this)), "Insufficient token balance");
        IERC20(_token).transfer(_to, _amount);
        emit TokensWithdrawn(_token, _to, _amount);
    }

    function getEthBalance() external view returns (uint256) {
        return address(this).balance;
    }

    function getTokenBalance(address _token) external view returns (uint256) {
        return IERC20(_token).balanceOf(address(this));
    }

    receive() external payable {
        emit EthDeposited(msg.sender, msg.value);
    }
}
