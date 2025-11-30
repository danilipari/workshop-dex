import { ethers, network } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log("\nDeploying SimpleDEX...\n");
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH\n");

  const TokenFactory = await ethers.getContractFactory("CryptoDevToken");
  const token = await TokenFactory.deploy();
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("✓ CryptoDevToken:", tokenAddress);

  const DEXFactory = await ethers.getContractFactory("SimpleDEX");
  const dex = await DEXFactory.deploy(tokenAddress);
  await dex.waitForDeployment();
  const dexAddress = await dex.getAddress();
  console.log("✓ SimpleDEX:", dexAddress);

  if (network.name === "hardhat") {
    const initialTokens = ethers.parseEther("1000");
    const initialEth = ethers.parseEther("10");

    console.log("\nAdding initial liquidity...");
    await token.approve(dexAddress, initialTokens);
    await dex.addLiquidity(initialTokens, { value: initialEth });
    console.log("✓ Liquidity added:", ethers.formatEther(initialEth), "ETH +", ethers.formatEther(initialTokens), "CD");

    console.log("\nTesting swap...");
    const swapEth = ethers.parseEther("1");
    const tokensBefore = await token.balanceOf(deployer.address);
    await dex.ethToCryptoDevToken(0, { value: swapEth });
    const tokensAfter = await token.balanceOf(deployer.address);
    const tokensReceived = tokensAfter - tokensBefore;
    console.log("✓ Swapped", ethers.formatEther(swapEth), "ETH for", ethers.formatEther(tokensReceived), "CD");
  }

  console.log("\nDeployment complete!");
  console.log("Token:", tokenAddress);
  console.log("SimpleDEX:", dexAddress);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
