const { task } = require("hardhat/config");

task("chain-info", "打印当前网络的链信息和账户余额")
  .setAction(async (_, hre) => {
    const accounts = await hre.ethers.getSigners();
    const chainId = await hre.ethers.provider.getNetwork();
    const blockNumber = await hre.ethers.provider.getBlockNumber();

    console.log("========================================");
    console.log("  区块链众筹 DApp - 链信息");
    console.log("========================================");
    console.log(`链 ID: ${chainId.chainId}`);
    console.log(`当前区块高度: ${blockNumber}`);
    console.log("----------------------------------------");
    console.log("账户列表:");
    console.log("----------------------------------------");

    for (let i = 0; i < accounts.length; i++) {
      const balance = await hre.ethers.provider.getBalance(accounts[i].address);
      console.log(
        `账户 #${i}: ${accounts[i].address}`
      );
      console.log(`  余额: ${hre.ethers.utils.formatEther(balance)} ETH`);
    }
    console.log("========================================");
  });

module.exports = {};
