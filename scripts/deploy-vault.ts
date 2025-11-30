import { ethers, network } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log("\nDeploying DEXWithVault...\n");
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH\n");

  const TokenFactory = await ethers.getContractFactory("CryptoDevToken");
  const token = await TokenFactory.deploy();
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("✓ CryptoDevToken:", tokenAddress);

  const VaultFactory = await ethers.getContractFactory("DEXVault");
  const vault = await VaultFactory.deploy();
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();
  console.log("✓ DEXVault:", vaultAddress);

  const DEXFactory = await ethers.getContractFactory("DEXWithVault");
  const dex = await DEXFactory.deploy(tokenAddress, vaultAddress);
  await dex.waitForDeployment();
  const dexAddress = await dex.getAddress();
  console.log("✓ DEXWithVault:", dexAddress);

  console.log("\nAuthorizing DEX...");
  await vault.authorizeDEX(dexAddress);
  console.log("✓ DEX authorized");

  if (network.name === "hardhat") {
    const initialTokens = ethers.parseEther("1000");
    const initialEth = ethers.parseEther("10");

    console.log("\nAdding initial liquidity...");
    await token.approve(dexAddress, initialTokens);
    await dex.addLiquidity(initialTokens, { value: initialEth });
    console.log("✓ Liquidity added:", ethers.formatEther(initialEth), "ETH +", ethers.formatEther(initialTokens), "CD");

    console.log("\nVerifying vault storage...");
    const vaultEth = await vault.getEthBalance();
    const vaultTokens = await vault.getTokenBalance(tokenAddress);
    console.log("✓ Vault ETH:", ethers.formatEther(vaultEth));
    console.log("✓ Vault tokens:", ethers.formatEther(vaultTokens));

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
  console.log("Vault:", vaultAddress);
  console.log("DEXWithVault:", dexAddress);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
