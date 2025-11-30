// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "./DEXVault.sol";

contract DEXWithVault is ERC20 {
    address public cryptoDevTokenAddress;
    DEXVault public vault;

    event LiquidityAdded(address indexed provider, uint256 ethAmount, uint256 tokenAmount, uint256 liquidity);
    event LiquidityRemoved(address indexed provider, uint256 ethAmount, uint256 tokenAmount, uint256 liquidity);
    event TokensPurchased(address indexed buyer, uint256 ethIn, uint256 tokensOut);
    event TokensSold(address indexed seller, uint256 tokensIn, uint256 ethOut);

    constructor(address _cryptoDevToken, address _vault) ERC20("CryptoDev LP Token", "CDLP") {
        require(_cryptoDevToken != address(0), "Token address cannot be null");
        require(_vault != address(0), "Vault address cannot be null");
        cryptoDevTokenAddress = _cryptoDevToken;
        vault = DEXVault(payable(_vault));
    }

    function getReserve() public view returns (uint256) {
        return vault.getTokenBalance(cryptoDevTokenAddress);
    }

    function addLiquidity(uint256 _amount) public payable returns (uint256) {
        uint256 liquidity;
        uint256 ethBalance = vault.getEthBalance();
        uint256 cryptoDevTokenReserve = getReserve();
        ERC20 cryptoDevToken = ERC20(cryptoDevTokenAddress);

        if (cryptoDevTokenReserve == 0) {
            cryptoDevToken.transferFrom(msg.sender, address(this), _amount);
            cryptoDevToken.approve(address(vault), _amount);
            vault.depositTokens(cryptoDevTokenAddress, _amount);
            vault.depositEth{value: msg.value}();

            liquidity = msg.value;
            _mint(msg.sender, liquidity);
            emit LiquidityAdded(msg.sender, msg.value, _amount, liquidity);
        } else {
            uint256 cryptoDevTokenAmount = (msg.value * cryptoDevTokenReserve) / ethBalance;
            require(_amount >= cryptoDevTokenAmount, "Amount of tokens sent is less than minimum");

            cryptoDevToken.transferFrom(msg.sender, address(this), cryptoDevTokenAmount);
            cryptoDevToken.approve(address(vault), cryptoDevTokenAmount);
            vault.depositTokens(cryptoDevTokenAddress, cryptoDevTokenAmount);
            vault.depositEth{value: msg.value}();

            liquidity = (totalSupply() * msg.value) / ethBalance;
            _mint(msg.sender, liquidity);
            emit LiquidityAdded(msg.sender, msg.value, cryptoDevTokenAmount, liquidity);
        }
        return liquidity;
    }

    function removeLiquidity(uint256 _amount) public returns (uint256, uint256) {
        require(_amount > 0, "Amount should be greater than zero");
        uint256 ethReserve = vault.getEthBalance();
        uint256 _totalSupply = totalSupply();

        uint256 ethAmount = (ethReserve * _amount) / _totalSupply;
        uint256 cryptoDevTokenAmount = (getReserve() * _amount) / _totalSupply;

        _burn(msg.sender, _amount);
        vault.withdrawEth(payable(msg.sender), ethAmount);
        vault.withdrawTokens(cryptoDevTokenAddress, msg.sender, cryptoDevTokenAmount);

        emit LiquidityRemoved(msg.sender, ethAmount, cryptoDevTokenAmount, _amount);
        return (ethAmount, cryptoDevTokenAmount);
    }

    function getAmountOfTokens(
        uint256 inputAmount,
        uint256 inputReserve,
        uint256 outputReserve
    ) public pure returns (uint256) {
        require(inputReserve > 0 && outputReserve > 0, "Invalid reserves");
        uint256 inputAmountWithFee = inputAmount * 99;
        uint256 numerator = inputAmountWithFee * outputReserve;
        uint256 denominator = (inputReserve * 100) + inputAmountWithFee;
        return numerator / denominator;
    }

    function ethToCryptoDevToken(uint256 _minTokens) public payable {
        uint256 tokenReserve = getReserve();
        uint256 ethReserve = vault.getEthBalance();
        uint256 tokensBought = getAmountOfTokens(msg.value, ethReserve, tokenReserve);

        require(tokensBought >= _minTokens, "Insufficient output amount");

        vault.depositEth{value: msg.value}();
        vault.withdrawTokens(cryptoDevTokenAddress, msg.sender, tokensBought);

        emit TokensPurchased(msg.sender, msg.value, tokensBought);
    }

    function cryptoDevTokenToEth(uint256 _tokensSold, uint256 _minEth) public {
        uint256 tokenReserve = getReserve();
        uint256 ethReserve = vault.getEthBalance();
        uint256 ethBought = getAmountOfTokens(_tokensSold, tokenReserve, ethReserve);

        require(ethBought >= _minEth, "Insufficient output amount");

        ERC20 cryptoDevToken = ERC20(cryptoDevTokenAddress);
        cryptoDevToken.transferFrom(msg.sender, address(this), _tokensSold);
        cryptoDevToken.approve(address(vault), _tokensSold);
        vault.depositTokens(cryptoDevTokenAddress, _tokensSold);
        vault.withdrawEth(payable(msg.sender), ethBought);

        emit TokensSold(msg.sender, _tokensSold, ethBought);
    }
}
