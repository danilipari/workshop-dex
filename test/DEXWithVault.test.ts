import { ethers } from "hardhat";
import { expect } from "chai";
import "@nomicfoundation/hardhat-chai-matchers";
import { DEXWithVault, DEXVault, CryptoDevToken } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("DEXWithVault", function () {
  let dex: DEXWithVault;
  let vault: DEXVault;
  let token: CryptoDevToken;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;

  const INITIAL_ETH = ethers.parseEther("10");
  const INITIAL_TOKENS = ethers.parseEther("1000");

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const TokenFactory = await ethers.getContractFactory("CryptoDevToken");
    token = await TokenFactory.deploy();
    await token.waitForDeployment();

    const VaultFactory = await ethers.getContractFactory("DEXVault");
    vault = await VaultFactory.deploy();
    await vault.waitForDeployment();

    const DEXFactory = await ethers.getContractFactory("DEXWithVault");
    dex = await DEXFactory.deploy(await token.getAddress(), await vault.getAddress());
    await dex.waitForDeployment();

    await vault.authorizeDEX(await dex.getAddress());

    await token.transfer(user1.address, INITIAL_TOKENS);
    await token.connect(user1).approve(await dex.getAddress(), ethers.MaxUint256);
  });

  describe("Deployment", function () {
    it("Should set the right addresses", async function () {
      expect(await dex.cryptoDevTokenAddress()).to.equal(await token.getAddress());
      expect(await dex.vault()).to.equal(await vault.getAddress());
    });

    it("Should have correct LP token name and symbol", async function () {
      expect(await dex.name()).to.equal("CryptoDev LP Token");
      expect(await dex.symbol()).to.equal("CDLP");
    });

    it("Should reject null addresses", async function () {
      const DEXFactory = await ethers.getContractFactory("DEXWithVault");
      await expect(
        DEXFactory.deploy(ethers.ZeroAddress, await vault.getAddress())
      ).to.be.revertedWith("Token address cannot be null");

      await expect(
        DEXFactory.deploy(await token.getAddress(), ethers.ZeroAddress)
      ).to.be.revertedWith("Vault address cannot be null");
    });
  });

  describe("Vault Integration", function () {
    it("Should store funds in vault, not in DEX", async function () {
      await dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH });

      expect(await vault.getEthBalance()).to.equal(INITIAL_ETH);
      expect(await vault.getTokenBalance(await token.getAddress())).to.equal(INITIAL_TOKENS);
      expect(await ethers.provider.getBalance(await dex.getAddress())).to.equal(0n);
      expect(await token.balanceOf(await dex.getAddress())).to.equal(0n);
    });

    it("Should emit vault events", async function () {
      await expect(dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH }))
        .to.emit(vault, "EthDeposited")
        .to.emit(vault, "TokensDeposited");
    });
  });

  describe("Add Liquidity", function () {
    it("Should add initial liquidity", async function () {
      await expect(dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH }))
        .to.emit(dex, "LiquidityAdded")
        .withArgs(user1.address, INITIAL_ETH, INITIAL_TOKENS, INITIAL_ETH);

      expect(await dex.getReserve()).to.equal(INITIAL_TOKENS);
      expect(await vault.getEthBalance()).to.equal(INITIAL_ETH);
      expect(await dex.balanceOf(user1.address)).to.equal(INITIAL_ETH);
    });

    it("Should add proportional liquidity", async function () {
      await dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH });

      await token.transfer(user2.address, ethers.parseEther("500"));
      await token.connect(user2).approve(await dex.getAddress(), ethers.MaxUint256);

      const addEth = ethers.parseEther("5");
      await dex.connect(user2).addLiquidity(ethers.parseEther("500"), { value: addEth });

      expect(await dex.balanceOf(user2.address)).to.equal(addEth);
    });

    it("Should fail if token amount is less than required", async function () {
      await dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH });

      await token.transfer(user2.address, ethers.parseEther("100"));
      await token.connect(user2).approve(await dex.getAddress(), ethers.MaxUint256);

      await expect(
        dex.connect(user2).addLiquidity(ethers.parseEther("100"), { value: ethers.parseEther("5") })
      ).to.be.revertedWith("Amount of tokens sent is less than minimum");
    });
  });

  describe("Remove Liquidity", function () {
    beforeEach(async function () {
      await dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH });
    });

    it("Should remove liquidity from vault", async function () {
      const lpBalance = await dex.balanceOf(user1.address);
      const halfLp = lpBalance / 2n;

      await expect(dex.connect(user1).removeLiquidity(halfLp))
        .to.emit(dex, "LiquidityRemoved")
        .to.emit(vault, "EthWithdrawn")
        .to.emit(vault, "TokensWithdrawn");

      expect(await dex.balanceOf(user1.address)).to.equal(halfLp);
    });

    it("Should fail with zero amount", async function () {
      await expect(dex.connect(user1).removeLiquidity(0)).to.be.revertedWith("Amount should be greater than zero");
    });
  });

  describe("ETH to Token Swap", function () {
    beforeEach(async function () {
      await dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH });
    });

    it("Should swap ETH for tokens using vault", async function () {
      const ethIn = ethers.parseEther("1");
      const expectedTokens = await dex.getAmountOfTokens(ethIn, INITIAL_ETH, INITIAL_TOKENS);

      await expect(dex.connect(user2).ethToCryptoDevToken(0, { value: ethIn }))
        .to.emit(dex, "TokensPurchased")
        .to.emit(vault, "EthDeposited")
        .to.emit(vault, "TokensWithdrawn");

      expect(await token.balanceOf(user2.address)).to.be.closeTo(expectedTokens, ethers.parseEther("0.1"));
    });

    it("Should fail if output below minimum", async function () {
      await expect(
        dex.connect(user2).ethToCryptoDevToken(ethers.parseEther("1000"), { value: ethers.parseEther("1") })
      ).to.be.revertedWith("Insufficient output amount");
    });
  });

  describe("Token to ETH Swap", function () {
    beforeEach(async function () {
      await dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH });
      await token.transfer(user2.address, ethers.parseEther("100"));
      await token.connect(user2).approve(await dex.getAddress(), ethers.MaxUint256);
    });

    it("Should swap tokens for ETH using vault", async function () {
      const tokensIn = ethers.parseEther("10");

      await expect(dex.connect(user2).cryptoDevTokenToEth(tokensIn, 0))
        .to.emit(dex, "TokensSold")
        .to.emit(vault, "TokensDeposited")
        .to.emit(vault, "EthWithdrawn");
    });

    it("Should fail if output below minimum", async function () {
      await expect(
        dex.connect(user2).cryptoDevTokenToEth(ethers.parseEther("10"), ethers.parseEther("100"))
      ).to.be.revertedWith("Insufficient output amount");
    });
  });

  describe("Vault Authorization", function () {
    it("Should fail if DEX not authorized", async function () {
      const VaultFactory = await ethers.getContractFactory("DEXVault");
      const newVault = await VaultFactory.deploy();
      await newVault.waitForDeployment();

      const DEXFactory = await ethers.getContractFactory("DEXWithVault");
      const unauthorizedDex = await DEXFactory.deploy(await token.getAddress(), await newVault.getAddress());
      await unauthorizedDex.waitForDeployment();

      await token.connect(user1).approve(await unauthorizedDex.getAddress(), ethers.MaxUint256);

      await expect(
        unauthorizedDex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH })
      ).to.be.revertedWith("Not authorized DEX");
    });

    it("Should allow owner to authorize and revoke DEX", async function () {
      const newDexAddress = user2.address;

      await expect(vault.authorizeDEX(newDexAddress))
        .to.emit(vault, "DEXAuthorized")
        .withArgs(newDexAddress);

      expect(await vault.authorizedDEXs(newDexAddress)).to.be.true;

      await expect(vault.revokeDEX(newDexAddress))
        .to.emit(vault, "DEXRevoked")
        .withArgs(newDexAddress);

      expect(await vault.authorizedDEXs(newDexAddress)).to.be.false;
    });

    it("Should fail to authorize null address", async function () {
      await expect(vault.authorizeDEX(ethers.ZeroAddress)).to.be.revertedWith("Invalid DEX address");
    });
  });

  describe("Price Calculation", function () {
    it("Should calculate correct token amounts with fee", async function () {
      const inputAmount = ethers.parseEther("1");
      const inputReserve = ethers.parseEther("10");
      const outputReserve = ethers.parseEther("1000");

      const output = await dex.getAmountOfTokens(inputAmount, inputReserve, outputReserve);

      const expectedOutput = (inputAmount * 99n * outputReserve) / (inputReserve * 100n + inputAmount * 99n);
      expect(output).to.equal(expectedOutput);
    });

    it("Should fail with invalid reserves", async function () {
      await expect(
        dex.getAmountOfTokens(ethers.parseEther("1"), 0, ethers.parseEther("1000"))
      ).to.be.revertedWith("Invalid reserves");
    });
  });
});
