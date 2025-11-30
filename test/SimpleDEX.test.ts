import { ethers } from "hardhat";
import { expect } from "chai";
import "@nomicfoundation/hardhat-chai-matchers";
import { SimpleDEX, CryptoDevToken } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("SimpleDEX", function () {
  let dex: SimpleDEX;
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

    const DEXFactory = await ethers.getContractFactory("SimpleDEX");
    dex = await DEXFactory.deploy(await token.getAddress());
    await dex.waitForDeployment();

    await token.transfer(user1.address, INITIAL_TOKENS);
    await token.connect(user1).approve(await dex.getAddress(), ethers.MaxUint256);
  });

  describe("Deployment", function () {
    it("Should set the right token address", async function () {
      expect(await dex.cryptoDevTokenAddress()).to.equal(await token.getAddress());
    });

    it("Should have correct LP token name and symbol", async function () {
      expect(await dex.name()).to.equal("CryptoDev LP Token");
      expect(await dex.symbol()).to.equal("CDLP");
    });

    it("Should reject null token address", async function () {
      const DEXFactory = await ethers.getContractFactory("SimpleDEX");
      await expect(DEXFactory.deploy(ethers.ZeroAddress)).to.be.revertedWith("Token address cannot be null");
    });
  });

  describe("Add Liquidity", function () {
    it("Should add initial liquidity", async function () {
      await dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH });

      expect(await dex.getReserve()).to.equal(INITIAL_TOKENS);
      expect(await ethers.provider.getBalance(await dex.getAddress())).to.equal(INITIAL_ETH);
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

    it("Should remove liquidity", async function () {
      const lpBalance = await dex.balanceOf(user1.address);
      const halfLp = lpBalance / 2n;

      const balanceBefore = await ethers.provider.getBalance(user1.address);
      const tx = await dex.connect(user1).removeLiquidity(halfLp);
      const receipt = await tx.wait();
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;

      const balanceAfter = await ethers.provider.getBalance(user1.address);
      const ethReceived = balanceAfter - balanceBefore + gasUsed;

      expect(ethReceived).to.be.closeTo(INITIAL_ETH / 2n, ethers.parseEther("0.01"));
      expect(await token.balanceOf(user1.address)).to.equal(INITIAL_TOKENS / 2n);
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

    it("Should swap ETH for tokens", async function () {
      const ethIn = ethers.parseEther("1");
      const expectedTokens = await dex.getAmountOfTokens(
        ethIn,
        INITIAL_ETH,
        INITIAL_TOKENS
      );

      await dex.connect(user2).ethToCryptoDevToken(0, { value: ethIn });
      expect(await token.balanceOf(user2.address)).to.be.closeTo(expectedTokens, ethers.parseEther("0.1"));
    });

    it("Should fail if output below minimum", async function () {
      const ethIn = ethers.parseEther("1");
      await expect(
        dex.connect(user2).ethToCryptoDevToken(ethers.parseEther("1000"), { value: ethIn })
      ).to.be.revertedWith("Insufficient output amount");
    });
  });

  describe("Token to ETH Swap", function () {
    beforeEach(async function () {
      await dex.connect(user1).addLiquidity(INITIAL_TOKENS, { value: INITIAL_ETH });
      await token.transfer(user2.address, ethers.parseEther("100"));
      await token.connect(user2).approve(await dex.getAddress(), ethers.MaxUint256);
    });

    it("Should swap tokens for ETH", async function () {
      const tokensIn = ethers.parseEther("10");
      const expectedEth = await dex.getAmountOfTokens(
        tokensIn,
        INITIAL_TOKENS,
        INITIAL_ETH
      );

      const balanceBefore = await ethers.provider.getBalance(user2.address);
      const tx = await dex.connect(user2).cryptoDevTokenToEth(tokensIn, 0);
      const receipt = await tx.wait();
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;

      const balanceAfter = await ethers.provider.getBalance(user2.address);
      const ethReceived = balanceAfter - balanceBefore + gasUsed;

      expect(ethReceived).to.be.closeTo(expectedEth, ethers.parseEther("0.01"));
    });

    it("Should fail if output below minimum", async function () {
      await expect(
        dex.connect(user2).cryptoDevTokenToEth(ethers.parseEther("10"), ethers.parseEther("100"))
      ).to.be.revertedWith("Insufficient output amount");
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
