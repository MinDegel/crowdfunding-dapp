import { createContext, useContext, useState, useCallback, useEffect } from "react";
import { ethers } from "ethers";
import { contractABI, CONTRACT_ADDRESS } from "../contractConfig";
import ACCOUNTS from "../config/accounts";

const Web3Context = createContext(null);

const RPC_URL = "http://127.0.0.1:8545";

export function Web3Provider({ children }) {
  const [account, setAccount] = useState("");
  const [accountIndex, setAccountIndex] = useState(0);
  const [contract, setContract] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [connected, setConnected] = useState(false);

  // 初始化合约实例
  const initContract = useCallback((_signer) => {
    const contractInstance = new ethers.Contract(
      CONTRACT_ADDRESS,
      contractABI,
      _signer
    );
    setContract(contractInstance);
    return contractInstance;
  }, []);

  // 用指定索引的账户连接（切换账户）
  const switchAccount = useCallback(
    async (index) => {
      const acc = ACCOUNTS[index];
      const _provider = new ethers.providers.JsonRpcProvider(RPC_URL);
      const _signer = new ethers.Wallet(acc.privateKey, _provider);

      setProvider(_provider);
      setSigner(_signer);
      setAccount(acc.address);
      setAccountIndex(index);
      setConnected(true);

      initContract(_signer);
    },
    [initContract]
  );

  // 页面加载时自动连接第一个账户
  useEffect(() => {
    switchAccount(0);
  }, [switchAccount]);

  // 获取所有项目
  const getAllProjects = useCallback(async () => {
    if (!contract) return [];
    try {
      const result = await contract.getAllProjects();
      const projects = [];
      for (let i = 0; i < result.ids.length; i++) {
        projects.push({
          id: result.ids[i].toNumber(),
          creator: result.creators[i],
          name: result.names[i],
          description: result.descriptions[i],
          goal: result.goals[i],
          deadline: result.deadlines[i].toNumber(),
          currentBalance: result.balances[i],
          contributorCount: result.contributorCounts[i].toNumber(),
          status: result.statuses[i],
        });
      }
      return projects;
    } catch (error) {
      console.error("获取项目列表失败:", error);
      return [];
    }
  }, [contract]);

  // 创建项目
  const createProject = useCallback(
    async (name, description, goalEth, durationDays) => {
      if (!contract) throw new Error("合约未初始化");
      const goal = ethers.utils.parseEther(goalEth.toString());
      const tx = await contract.createProject(
        name,
        description,
        goal,
        durationDays
      );
      return await tx.wait();
    },
    [contract]
  );

  // 捐款
  const contribute = useCallback(
    async (projectId, amountEth) => {
      if (!contract) throw new Error("合约未初始化");
      const tx = await contract.contribute(projectId, {
        value: ethers.utils.parseEther(amountEth.toString()),
      });
      return await tx.wait();
    },
    [contract]
  );

  // 结算项目
  const finalizeProject = useCallback(
    async (projectId) => {
      if (!contract) throw new Error("合约未初始化");
      const tx = await contract.finalizeProject(projectId);
      return await tx.wait();
    },
    [contract]
  );

  // 提取资金
  const claimFunds = useCallback(
    async (projectId) => {
      if (!contract) throw new Error("合约未初始化");
      const tx = await contract.claimFunds(projectId);
      return await tx.wait();
    },
    [contract]
  );

  // 退款
  const refund = useCallback(
    async (projectId) => {
      if (!contract) throw new Error("合约未初始化");
      const tx = await contract.refund(projectId);
      return await tx.wait();
    },
    [contract]
  );

  // 完成里程碑
  const completeMilestone = useCallback(
    async (projectId, milestoneIndex) => {
      if (!contract) throw new Error("合约未初始化");
      const tx = await contract.completeMilestone(projectId, milestoneIndex);
      return await tx.wait();
    },
    [contract]
  );

  // 获取项目详情
  const getProject = useCallback(
    async (projectId) => {
      if (!contract) return null;
      try {
        return await contract.getProject(projectId);
      } catch (error) {
        console.error("获取项目详情失败:", error);
        return null;
      }
    },
    [contract]
  );

  // 获取贡献者列表
  const getContributors = useCallback(
    async (projectId) => {
      if (!contract) return { addrs: [], amounts: [] };
      try {
        const result = await contract.getContributors(projectId);
        // Solidity tuple (address[], uint256[]) → 转为命名字段对象
        return { addrs: result[0], amounts: result[1] };
      } catch (error) {
        console.error("获取贡献者失败:", error);
        return { addrs: [], amounts: [] };
      }
    },
    [contract]
  );

  // 获取里程碑
  const getMilestones = useCallback(
    async (projectId) => {
      if (!contract) return null;
      try {
        const result = await contract.getMilestones(projectId);
        // Solidity tuple → 转为命名字段对象
        return {
          descriptions: result[0],
          amounts: result[1],
          deadlines: result[2],
          statuses: result[3],
        };
      } catch (error) {
        console.error("获取里程碑失败:", error);
        return null;
      }
    },
    [contract]
  );

  // 时间快进（Hardhat 本地链专用）
  const fastForward = useCallback(
    async (days) => {
      const rpcProvider = new ethers.providers.JsonRpcProvider("http://127.0.0.1:8545");
      await rpcProvider.send("evm_increaseTime", [86400 * days]);
      await rpcProvider.send("evm_mine", []);
    },
    []
  );

  const value = {
    account,
    accountIndex,
    connected,
    contract,
    provider,
    signer,
    accountsList: ACCOUNTS,
    switchAccount,
    fastForward,
    getAllProjects,
    createProject,
    contribute,
    finalizeProject,
    claimFunds,
    refund,
    completeMilestone,
    getProject,
    getContributors,
    getMilestones,
  };

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
}

export function useWeb3() {
  const context = useContext(Web3Context);
  if (!context) {
    throw new Error("useWeb3 must be used within a Web3Provider");
  }
  return context;
}

export default Web3Context;
