// 端到端测试 — 完全模拟前端用户操作流程
// 使用 JsonRpcProvider + Wallet 直连（和前端的 Web3Context 一致）
const { ethers } = require("hardhat");

async function main() {
  console.log("═══════════════════════════════════════════════");
  console.log("  端到端测试 — 模拟前端完整操作流程");
  console.log("═══════════════════════════════════════════════\n");

  const RPC = "http://127.0.0.1:8545";

  // 和前端的 accounts.js 一致的私钥
  const ACCOUNTS = [
    { name: "账户#0(部署者)", pk: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" },
    { name: "账户#1(捐赠者A)", pk: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" },
    { name: "账户#2(捐赠者B)", pk: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a" },
    { name: "账户#3(捐赠者C)", pk: "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6" },
    { name: "账户#4(捐赠者D)", pk: "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a" },
  ];

  const providers = ACCOUNTS.map(() => new ethers.providers.JsonRpcProvider(RPC));
  const signers = ACCOUNTS.map((a, i) => new ethers.Wallet(a.pk, providers[i]));

  // 先部署合约（和前端的 contractConfig.js 一致）
  console.log("📦 部署合约...");
  const factory = new ethers.ContractFactory(
    require("../artifacts/contracts/Crowdfunding.sol/Crowdfunding.json").abi,
    require("../artifacts/contracts/Crowdfunding.sol/Crowdfunding.json").bytecode,
    signers[0]
  );
  const deployed = await factory.deploy();
  await deployed.deployed();
  const CONTRACT_ADDR = deployed.address;
  console.log(`  合约地址: ${CONTRACT_ADDR}\n`);

  const ABI = require("../artifacts/contracts/Crowdfunding.sol/Crowdfunding.json").abi;
  const contracts = signers.map((s) => new ethers.Contract(CONTRACT_ADDR, ABI, s));

  let pass = 0, fail = 0;

  function check(name, condition) {
    if (condition) { pass++; console.log(`  ✅ ${name}`); }
    else { fail++; console.log(`  ❌ ${name}`); }
  }

  // ═══════════ 测试1: 创建项目 ═══════
  console.log("\n📝 测试1: 账户#0 发起项目「救助流浪猫」目标 2 ETH / 30天");
  try {
    const tx = await contracts[0].createProject(
      "救助流浪猫",
      "为校园流浪猫筹集食物和医疗费用",
      ethers.utils.parseEther("2"),
      30, [], [], []
    );
    const receipt = await tx.wait();
    check("交易成功", receipt.status === 1);
  } catch (e) { check("交易成功", false); console.log("    错误:", e.reason); }

  // 验证项目数量
  const count = await contracts[0].projectCount();
  check("项目数量 = 1", count.toNumber() === 1);
  console.log(`    项目数量: ${count}`);

  // ═══════════ 测试2: 获取项目详情 ═══════════
  console.log("\n🔍 测试2: 获取项目详情");
  const project = await contracts[0].getProject(1);
  check("项目名称正确", project.name === "救助流浪猫");
  check("目标金额 = 2 ETH", project.goal.eq(ethers.utils.parseEther("2")));
  check("状态 = Active", project.status === 0);
  check("当前余额 = 0", project.currentBalance.eq(0));
  console.log(`    名称: ${project.name}, 目标: ${ethers.utils.formatEther(project.goal)} ETH`);

  // ═══════════ 测试3: 捐款 ═══════════
  console.log("\n💰 测试3: 多个账户捐款（模拟前端下拉框切换账户）");

  // 账户#1 捐 1.5 ETH
  console.log("  切换到 账户#1 → 捐款 1.5 ETH");
  const tx1 = await contracts[1].contribute(1, { value: ethers.utils.parseEther("1.5") });
  await tx1.wait();
  const proj1 = await contracts[0].getProject(1);
  check("余额 = 1.5 ETH", proj1.currentBalance.eq(ethers.utils.parseEther("1.5")));
  check("捐赠人数 = 1", proj1.contributorCount.toNumber() === 1);
  check("账户#1 是早鸟", await contracts[0].checkEarlyBird(1, signers[1].address));

  // 账户#2 捐 0.5 ETH
  console.log("  切换到 账户#2 → 捐款 0.5 ETH");
  const tx2 = await contracts[2].contribute(1, { value: ethers.utils.parseEther("0.5") });
  await tx2.wait();
  const proj2 = await contracts[0].getProject(1);
  check("余额 = 2 ETH (达到目标!)", proj2.currentBalance.eq(ethers.utils.parseEther("2")));
  check("捐赠人数 = 2", proj2.contributorCount.toNumber() === 2);
  check("账户#2 是早鸟", await contracts[0].checkEarlyBird(1, signers[2].address));

  // ═══════════ 测试4: 获取捐赠者列表 ═══════════
  console.log("\n👥 测试4: 查看捐赠者列表");
  const [addrs, amounts] = await contracts[0].getContributors(1);
  check("捐赠者数量 = 2", addrs.length === 2);
  check("第一位捐赠 1.5 ETH", amounts[0].eq(ethers.utils.parseEther("1.5")));
  check("第二位捐赠 0.5 ETH", amounts[1].eq(ethers.utils.parseEther("0.5")));
  console.log(`    捐赠者0: ${addrs[0].substring(0,10)}... → ${ethers.utils.formatEther(amounts[0])} ETH`);
  console.log(`    捐赠者1: ${addrs[1].substring(0,10)}... → ${ethers.utils.formatEther(amounts[1])} ETH`);

  // ═══════════ 测试5: 时间快进 + 结算 ═══════════
  console.log("\n⏰ 测试5: 时间快进31天 → 结算项目");
  await ethers.provider.send("evm_increaseTime", [86400 * 31]);
  await ethers.provider.send("evm_mine");
  console.log("  已快进 31 天");

  const txFinal = await contracts[0].finalizeProject(1);
  await txFinal.wait();
  const projFinal = await contracts[0].getProject(1);
  check("状态变为 Success", projFinal.status === 1);

  // ═══════════ 测试6: 创建者提取资金 ═══════════
  console.log("\n💸 测试6: 创建者(账户#0)提取资金");
  const balBefore = await providers[0].getBalance(signers[0].address);
  const txClaim = await contracts[0].claimFunds(1);
  const receipt = await txClaim.wait();
  const gasCost = receipt.gasUsed.mul(receipt.effectiveGasPrice);
  const balAfter = await providers[0].getBalance(signers[0].address);
  const received = balAfter.sub(balBefore).add(gasCost);
  check("提取金额 = 2 ETH", received.eq(ethers.utils.parseEther("2")));
  console.log(`    提取前余额: ${ethers.utils.formatEther(balBefore)} ETH`);
  console.log(`    提取后余额: ${ethers.utils.formatEther(balAfter)} ETH`);
  console.log(`    实际收到: ${ethers.utils.formatEther(received)} ETH`);

  // ═══════════ 测试7: 失败项目 + 退款 ═══════════
  console.log("\n🔄 测试7: 创建失败项目 → 测试退款");
  const txCreate2 = await contracts[0].createProject(
    "不可能完成的项目",
    "目标100 ETH，没人捐",
    ethers.utils.parseEther("100"),
    30, [], [], []
  );
  await txCreate2.wait();
  check("项目2创建成功", (await contracts[0].projectCount()).toNumber() === 2);

  // 账户#3 捐 1 ETH
  await contracts[3].contribute(2, { value: ethers.utils.parseEther("1") });
  check("账户#3 捐款成功", true);

  // 快进31天 + 结算
  await ethers.provider.send("evm_increaseTime", [86400 * 31]);
  await ethers.provider.send("evm_mine");
  await contracts[0].finalizeProject(2);
  const projFailed = await contracts[0].getProject(2);
  check("项目2状态 = Failed", projFailed.status === 2);

  // 退款
  const refundBefore = await providers[3].getBalance(signers[3].address);
  const txRefund = await contracts[3].refund(2);
  const refundReceipt = await txRefund.wait();
  const refundGas = refundReceipt.gasUsed.mul(refundReceipt.effectiveGasPrice);
  const refundAfter = await providers[3].getBalance(signers[3].address);
  const refunded = refundAfter.sub(refundBefore).add(refundGas);
  check("退款金额 = 1 ETH", refunded.eq(ethers.utils.parseEther("1")));

  // 重复退款被拦截（合约层 revert 或 gas 估算失败都是成功拦截）
  try {
    await contracts[3].refund(2);
    check("重复退款被拦截", false);
  } catch (e) {
    check("重复退款被拦截", true); // 只要抛异常就说明被拦截了
  }

  // ═══════════ 测试8: 带里程碑的项目 ═══════════
  console.log("\n🎯 测试8: 里程碑项目（加分项）");
  const txMile = await contracts[0].createProject(
    "分期开发项目", "3个里程碑各0.5 ETH",
    ethers.utils.parseEther("1.5"), 60,
    ["前端完成", "后端完成", "部署上线"],
    [ethers.utils.parseEther("0.5"), ethers.utils.parseEther("0.5"), ethers.utils.parseEther("0.5")],
    [30, 15, 15]
  );
  await txMile.wait();
  check("里程碑项目创建成功", (await contracts[0].projectCount()).toNumber() === 3);

  // 捐款达到目标
  await contracts[1].contribute(3, { value: ethers.utils.parseEther("1.5") });

  // 快进61天 + 结算
  await ethers.provider.send("evm_increaseTime", [86400 * 61]);
  await ethers.provider.send("evm_mine");
  await contracts[0].finalizeProject(3);
  const projMS = await contracts[0].getProject(3);
  check("里程碑项目状态 = Success", projMS.status === 1);

  // 第一个里程碑自动完成
  const ms1 = await contracts[0].getMilestones(3);
  check("里程碑#0 自动完成", ms1.statuses[0] === 1);
  console.log(`    里程碑: ${ms1.descriptions[0]} → ${ms1.statuses[0] === 1 ? '已完成' : '待完成'}`);

  // 提取第一个里程碑资金
  await contracts[0].claimFunds(3);
  const projAfter1 = await contracts[0].getProject(3);
  check("第一次提取 0.5 ETH", projAfter1.totalReleased.eq(ethers.utils.parseEther("0.5")));
  check("剩余余额 = 1 ETH", projAfter1.currentBalance.eq(ethers.utils.parseEther("1")));

  // 完成第二个里程碑
  await ethers.provider.send("evm_increaseTime", [86400 * 31]);
  await ethers.provider.send("evm_mine");
  await contracts[0].completeMilestone(3, 1);
  const ms2 = await contracts[0].getMilestones(3);
  check("里程碑#1 手动完成", ms2.statuses[1] === 1);

  // 提取第二个里程碑
  await contracts[0].claimFunds(3);
  const projAfter2 = await contracts[0].getProject(3);
  check("第二次提取 0.5 ETH", projAfter2.totalReleased.eq(ethers.utils.parseEther("1")));
  check("剩余余额 = 0.5 ETH", projAfter2.currentBalance.eq(ethers.utils.parseEther("0.5")));

  // ═══════════ 结果汇总 ═══════════
  console.log("\n═══════════════════════════════════════════════");
  console.log(`  测试结果: ${pass} 通过 / ${pass + fail} 总计`);
  if (fail === 0) {
    console.log("  🎉 全部通过！前端可以放心使用");
  } else {
    console.log(`  ⚠️ ${fail} 项失败，需要修复`);
  }
  console.log("═══════════════════════════════════════════════\n");
}

main()
  .then(() => process.exit(0))
  .catch((e) => { console.error(e); process.exit(1); });
