const hre = require("hardhat");

async function main() {
  console.log("========================================");
  console.log("  区块链众筹 DApp - 合约部署");
  console.log("========================================");

  // 获取部署账户
  const [deployer] = await hre.ethers.getSigners();
  console.log(`部署账户: ${deployer.address}`);
  console.log(`账户余额: ${hre.ethers.utils.formatEther(await deployer.getBalance())} ETH`);

  // 部署合约
  console.log("----------------------------------------");
  console.log("正在部署 Crowdfunding 合约...");

  const Crowdfunding = await hre.ethers.getContractFactory("Crowdfunding");
  const crowdfunding = await Crowdfunding.deploy();
  await crowdfunding.deployed();

  console.log(`合约已部署到地址: ${crowdfunding.address}`);

  // 获取部署交易信息
  const deployTx = crowdfunding.deployTransaction;
  const receipt = await deployTx.wait();
  console.log(`部署交易哈希: ${receipt.transactionHash}`);
  console.log(`Gas 消耗: ${receipt.gasUsed.toString()}`);
  console.log("========================================");
  console.log("  部署成功！");
  console.log("========================================");

  // 输出合约信息供前端使用
  console.log("\n-- 合约信息 --");
  console.log(`合约地址: ${crowdfunding.address}`);

  // 自动更新前端配置文件
  const fs = require("fs");
  const path = require("path");
  const configPath = path.join(__dirname, "..", "frontend", "src", "contractConfig.js");
  const configContent = `import contractABI from "./contractABI.json";

const CONTRACT_ADDRESS = "${crowdfunding.address}";

export { contractABI, CONTRACT_ADDRESS };
`;
  fs.writeFileSync(configPath, configContent);
  console.log(`✅ 前端配置已自动更新: frontend/src/contractConfig.js`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
