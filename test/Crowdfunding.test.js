const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

describe("Crowdfunding 众筹系统测试", function () {
  // 部署合约的 fixture
  async function deployCrowdfundingFixture() {
    const [owner, contributor1, contributor2, contributor3, contributor4] =
      await ethers.getSigners();

    const Crowdfunding = await ethers.getContractFactory("Crowdfunding");
    const crowdfunding = await Crowdfunding.deploy();

    return {
      crowdfunding,
      owner,
      contributor1,
      contributor2,
      contributor3,
      contributor4,
    };
  }

  describe("项目创建", function () {
    it("应该成功创建一个基本众筹项目", async function () {
      const { crowdfunding, owner } = await loadFixture(
        deployCrowdfundingFixture
      );

      const tx = await crowdfunding.createProject(
        "救助流浪猫",
        "为校园流浪猫筹集食物和医疗费用",
        ethers.utils.parseEther("10"), // 目标10 ETH
        30);

      await tx.wait();

      expect(await crowdfunding.projectCount()).to.equal(1);

      const project = await crowdfunding.getProject(1);
      expect(project.name).to.equal("救助流浪猫");
      expect(project.creator).to.equal(owner.address);
      expect(project.goal).to.equal(ethers.utils.parseEther("10"));
      expect(project.status).to.equal(0); // Active
      expect(project.currentBalance).to.equal(0);
    });

    it("应该成功创建带里程碑的项目", async function () {
      const { crowdfunding } = await loadFixture(deployCrowdfundingFixture);

      await crowdfunding.createProject(
        "开发去中心化应用",
        "开发一个去中心化社交平台",
        ethers.utils.parseEther("30"),
        60
      );

      const project = await crowdfunding.getProject(1);
      expect(project.name).to.equal("开发去中心化应用");

      const milestones = await crowdfunding.getMilestones(1);
      expect(milestones.descriptions.length).to.equal(1);
      expect(milestones.amounts[0]).to.equal(ethers.utils.parseEther("18"));    // 60% of 30
      expect(milestones.statuses[0]).to.equal(0); // Pending
    });

    it("项目名称为空时应该失败", async function () {
      const { crowdfunding } = await loadFixture(deployCrowdfundingFixture);

      await expect(
        crowdfunding.createProject("", "描述", ethers.utils.parseEther("10"), 30)
      ).to.be.revertedWith("项目名称不能为空");
    });

    it("目标金额为0时应该失败", async function () {
      const { crowdfunding } = await loadFixture(deployCrowdfundingFixture);

      await expect(
        crowdfunding.createProject("项目", "描述", 0, 30)
      ).to.be.revertedWith("目标金额必须大于0");
    });

    it("里程碑自动生成60%阈值", async function () {
      const { crowdfunding } = await loadFixture(deployCrowdfundingFixture);

      await crowdfunding.createProject(
        "项目", "描述", ethers.utils.parseEther("10"), 30
      );

      const ms = await crowdfunding.getMilestones(1);
      expect(ms.descriptions.length).to.equal(1);
      expect(ms.amounts[0]).to.equal(ethers.utils.parseEther("6"));  // 60% of 10
    });
  });

  describe("捐款功能", function () {
    it("用户应该能够成功捐款", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "救助流浪猫",
        "描述",
        ethers.utils.parseEther("10"),
        30);

      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("1") });

      const project = await crowdfunding.getProject(1);
      expect(project.currentBalance).to.equal(ethers.utils.parseEther("1"));
      expect(project.contributorCount).to.equal(1);
    });

    it("前10位捐款者应被标记为早鸟", async function () {
      const { crowdfunding, contributor1, contributor2, contributor3 } =
        await loadFixture(deployCrowdfundingFixture);

      await crowdfunding.createProject(
        "救助流浪猫",
        "描述",
        ethers.utils.parseEther("10"),
        30);

      // contributor1 捐款 → 早鸟
      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("0.1") });

      expect(
        await crowdfunding.checkEarlyBird(1, contributor1.address)
      ).to.equal(true);

      // contributor2 捐款 → 早鸟
      await crowdfunding
        .connect(contributor2)
        .contribute(1, { value: ethers.utils.parseEther("0.1") });

      expect(
        await crowdfunding.checkEarlyBird(1, contributor2.address)
      ).to.equal(true);
    });

    it("多次捐款应该累加金额", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "救助流浪猫",
        "描述",
        ethers.utils.parseEther("10"),
        30);

      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("1") });
      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("2") });

      expect(
        await crowdfunding.getUserContribution(1, contributor1.address)
      ).to.equal(ethers.utils.parseEther("3"));

      // contributorCount 不重复计算
      const project = await crowdfunding.getProject(1);
      expect(project.contributorCount).to.equal(1);
    });

    it("向不存在的项目捐款应该失败", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await expect(
        crowdfunding
          .connect(contributor1)
          .contribute(999, { value: ethers.utils.parseEther("1") })
      ).to.be.revertedWith("项目不存在");
    });

    it("捐款金额为0应该失败", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "救助流浪猫",
        "描述",
        ethers.utils.parseEther("10"),
        30);

      await expect(
        crowdfunding
          .connect(contributor1)
          .contribute(1, { value: 0 })
      ).to.be.revertedWith("捐款金额必须大于0");
    });
  });

  describe("项目结算", function () {
    it("达到目标金额后应该标记为成功", async function () {
      const { crowdfunding, contributor1, contributor2 } = await loadFixture(
        deployCrowdfundingFixture
      );

      // 创建项目，持续时间很短（1天，但我们用时间穿越来测试）
      await crowdfunding.createProject(
        "项目",
        "描述",
        ethers.utils.parseEther("10"),
        1);

      // 捐款达到目标
      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("6") });
      await crowdfunding
        .connect(contributor2)
        .contribute(1, { value: ethers.utils.parseEther("4") });

      // 时间穿越到截止日期之后
      await ethers.provider.send("evm_increaseTime", [86401]); // 1天+1秒
      await ethers.provider.send("evm_mine");

      await crowdfunding.finalizeProject(1);

      const project = await crowdfunding.getProject(1);
      expect(project.status).to.equal(1); // Success
    });

    it("未达到目标金额应该标记为失败", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "项目",
        "描述",
        ethers.utils.parseEther("10"),
        1);

      // 捐款但未达到目标
      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("3") });

      // 时间穿越
      await ethers.provider.send("evm_increaseTime", [86401]);
      await ethers.provider.send("evm_mine");

      await crowdfunding.finalizeProject(1);

      const project = await crowdfunding.getProject(1);
      expect(project.status).to.equal(2); // Failed
    });

    it("未到截止时间不能结算", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "项目",
        "描述",
        ethers.utils.parseEther("10"),
        30);

      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("11") });

      await expect(crowdfunding.finalizeProject(1)).to.be.revertedWith(
        "项目尚未截止"
      );
    });
  });

  describe("资金提取", function () {
    it("项目创建者应该能提取成功项目的资金", async function () {
      const { crowdfunding, owner, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "项目",
        "描述",
        ethers.utils.parseEther("10"),
        1);

      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("10") });

      await ethers.provider.send("evm_increaseTime", [86401]);
      await ethers.provider.send("evm_mine");

      await crowdfunding.finalizeProject(1);

      // 记录提取前的余额
      const balanceBefore = await ethers.provider.getBalance(owner.address);

      const tx = await crowdfunding.claimFunds(1);
      const receipt = await tx.wait();

      // 计算 gas 消耗
      const gasCost = receipt.gasUsed.mul(receipt.effectiveGasPrice);

      const balanceAfter = await ethers.provider.getBalance(owner.address);
      const diff = balanceAfter.sub(balanceBefore).add(gasCost);

      expect(diff).to.equal(ethers.utils.parseEther("10"));
    });

    it("非创建者不能提取资金", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "项目",
        "描述",
        ethers.utils.parseEther("10"),
        1);

      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("10") });

      await ethers.provider.send("evm_increaseTime", [86401]);
      await ethers.provider.send("evm_mine");

      await crowdfunding.finalizeProject(1);

      await expect(
        crowdfunding.connect(contributor1).claimFunds(1)
      ).to.be.revertedWith("只有项目发起人可以操作");
    });
  });

  describe("退款", function () {
    it("项目失败后捐赠者应该能退款", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "项目",
        "描述",
        ethers.utils.parseEther("10"),
        1);

      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("3") });

      await ethers.provider.send("evm_increaseTime", [86401]);
      await ethers.provider.send("evm_mine");

      await crowdfunding.finalizeProject(1);

      const balanceBefore = await ethers.provider.getBalance(
        contributor1.address
      );

      const tx = await crowdfunding.connect(contributor1).refund(1);
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed.mul(receipt.effectiveGasPrice);

      const balanceAfter = await ethers.provider.getBalance(
        contributor1.address
      );
      const diff = balanceAfter.sub(balanceBefore).add(gasCost);

      expect(diff).to.equal(ethers.utils.parseEther("3"));
    });

    it("项目成功后不能退款", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "项目",
        "描述",
        ethers.utils.parseEther("10"),
        1);

      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("10") });

      await ethers.provider.send("evm_increaseTime", [86401]);
      await ethers.provider.send("evm_mine");

      await crowdfunding.finalizeProject(1);

      await expect(
        crowdfunding.connect(contributor1).refund(1)
      ).to.be.revertedWith("项目未失败，无法退款");
    });

    it("不能重复退款", async function () {
      const { crowdfunding, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "项目",
        "描述",
        ethers.utils.parseEther("10"),
        1);

      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("3") });

      await ethers.provider.send("evm_increaseTime", [86401]);
      await ethers.provider.send("evm_mine");

      await crowdfunding.finalizeProject(1);
      await crowdfunding.connect(contributor1).refund(1);

      await expect(
        crowdfunding.connect(contributor1).refund(1)
      ).to.be.revertedWith("已经退款过了");
    });
  });

  describe("里程碑功能", function () {
    it("筹款达60%即可完成里程碑并提前提取30%", async function () {
      const { crowdfunding, owner, contributor1 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject(
        "里程碑项目", "描述",
        ethers.utils.parseEther("30"), 60
      );

      // 捐款达到60%里程碑（18 ETH）
      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("18") });

      // 创建者在筹款期间完成里程碑
      await crowdfunding.completeMilestone(1, 0);
      let ms = await crowdfunding.getMilestones(1);
      expect(ms.statuses[0]).to.equal(1); // Completed

      // 提取里程碑资金：18 / 2 = 9 ETH = 30% of goal
      await crowdfunding.claimFunds(1);
      const proj = await crowdfunding.getProject(1);
      expect(proj.totalReleased).to.equal(ethers.utils.parseEther("9"));
      expect(proj.currentBalance).to.equal(ethers.utils.parseEther("9")); // 18-9=9

      // 继续捐款至100%然后到期结算（还需21 ETH）
      await crowdfunding
        .connect(contributor1)
        .contribute(1, { value: ethers.utils.parseEther("21") });
      // 现在余额 9+21=30 ETH

      await ethers.provider.send("evm_increaseTime", [86401 * 61]);
      await ethers.provider.send("evm_mine");
      await crowdfunding.finalizeProject(1);

      // 成功后提取剩余余额
      await crowdfunding.claimFunds(1);
      const final = await crowdfunding.getProject(1);
      expect(final.totalReleased).to.equal(ethers.utils.parseEther("39")); // 9+30
      expect(final.currentBalance).to.equal(0);
    });
  });

  describe("查询功能", function () {
    it("应该能获取所有项目列表", async function () {
      const { crowdfunding } = await loadFixture(deployCrowdfundingFixture);

      await crowdfunding.createProject("项目A", "描述A", ethers.utils.parseEther("5"), 30);
      await crowdfunding.createProject("项目B", "描述B", ethers.utils.parseEther("10"), 60);

      const result = await crowdfunding.getAllProjects();
      expect(result.ids.length).to.equal(2);
      expect(result.names[0]).to.equal("项目A");
      expect(result.names[1]).to.equal("项目B");
    });

    it("应该能获取捐赠者列表", async function () {
      const { crowdfunding, contributor1, contributor2 } = await loadFixture(
        deployCrowdfundingFixture
      );

      await crowdfunding.createProject("项目", "描述", ethers.utils.parseEther("10"), 30);

      await crowdfunding.connect(contributor1).contribute(1, { value: ethers.utils.parseEther("2") });
      await crowdfunding.connect(contributor2).contribute(1, { value: ethers.utils.parseEther("3") });

      const [addrs, amounts] = await crowdfunding.getContributors(1);
      expect(addrs.length).to.equal(2);
      expect(amounts[0]).to.equal(ethers.utils.parseEther("2"));
      expect(amounts[1]).to.equal(ethers.utils.parseEther("3"));
    });
  });
});
