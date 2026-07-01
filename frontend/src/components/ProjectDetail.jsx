import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../context/Web3Context";

const STATUS_MAP = {
  0: { label: "进行中", color: "#38a169", bg: "#c6f6d5" },
  1: { label: "已成功", color: "#2b6cb0", bg: "#bee3f8" },
  2: { label: "已失败", color: "#c53030", bg: "#fed7d7" },
};

const MS_STATUS_MAP = {
  0: { label: "待完成", color: "#a0aec0" },
  1: { label: "已完成", color: "#38a169" },
  2: { label: "已释放", color: "#2b6cb0" },
};

export default function ProjectDetail({
  projectId,
  setCurrentView,
}) {
  const {
    getProject,
    getContributors,
    getMilestones,
    contribute,
    finalizeProject,
    claimFunds,
    refund,
    completeMilestone,
    fastForward,
    account,
    contract,
  } = useWeb3();

  const [project, setProject] = useState(null);
  const [contributors, setContributors] = useState({ addrs: [], amounts: [] });
  const [milestones, setMilestones] = useState(null);
  const [contributionAmount, setContributionAmount] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [userContribution, setUserContribution] = useState(null);
  const [chainTime, setChainTime] = useState(Math.floor(Date.now() / 1000));

  const loadData = useCallback(async () => {
    if (!contract || !projectId) return;
    setLoading(true);
    setError("");
    try {
      const p = await getProject(projectId);
      if (!p) { setError("项目不存在"); setLoading(false); return; }

      // 同步获取链上当前时间
      const rpcProvider = new ethers.providers.JsonRpcProvider("http://127.0.0.1:8545");
      const block = await rpcProvider.getBlock("latest");
      setChainTime(block.timestamp);

      const cResult = await getContributors(projectId);
      const mResult = await getMilestones(projectId);

      setProject(p);
      setContributors(cResult || { addrs: [], amounts: [] });
      setMilestones(mResult);

      if (account) {
        try {
          const uc = await contract.getUserContribution(projectId, account);
          setUserContribution(uc);
        } catch { setUserContribution(ethers.BigNumber.from(0)); }
      }
    } catch (err) {
      console.error("加载项目详情失败:", err);
      setError("加载失败: " + (err.reason || err.message || "未知错误"));
    }
    setLoading(false);
  }, [contract, projectId, account, getProject, getContributors, getMilestones]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleContribute = async () => {
    if (!contributionAmount || parseFloat(contributionAmount) <= 0) {
      alert("请输入有效的捐款金额");
      return;
    }
    setActionLoading("contribute");
    try {
      const receipt = await contribute(projectId, contributionAmount);
      alert(`捐款成功！\nGas 消耗: ${receipt.gasUsed.toString()}`);
      setContributionAmount("");
      await loadData();
    } catch (error) {
      alert("捐款失败: " + (error.reason || error.message));
    } finally {
      setActionLoading("");
    }
  };

  const handleFinalize = async () => {
    setActionLoading("finalize");
    try {
      const receipt = await finalizeProject(projectId);
      alert(`项目已结算！\nGas 消耗: ${receipt.gasUsed.toString()}`);
      await loadData();
    } catch (error) {
      alert("结算失败: " + (error.reason || error.message));
    } finally {
      setActionLoading("");
    }
  };

  const handleClaimFunds = async () => {
    setActionLoading("claim");
    try {
      const receipt = await claimFunds(projectId);
      alert(`资金提取成功！\nGas 消耗: ${receipt.gasUsed.toString()}`);
      await loadData();
    } catch (error) {
      alert("提取失败: " + (error.reason || error.message));
    } finally {
      setActionLoading("");
    }
  };

  const handleRefund = async () => {
    setActionLoading("refund");
    try {
      const receipt = await refund(projectId);
      alert(`退款成功！\nGas 消耗: ${receipt.gasUsed.toString()}`);
      await loadData();
    } catch (error) {
      alert("退款失败: " + (error.reason || error.message));
    } finally {
      setActionLoading("");
    }
  };

  const handleFastForward = async () => {
    if (!project) return;
    const deadline = project.deadline.toNumber();
    const daysNeeded = Math.ceil((deadline - chainTime) / 86400) + 1;
    if (daysNeeded <= 0) {
      alert("项目已截止");
      return;
    }
    setActionLoading("fastforward");
    try {
      await fastForward(daysNeeded);
      // 更新链上时间并自动结算
      const rpcProvider = new ethers.providers.JsonRpcProvider("http://127.0.0.1:8545");
      const block = await rpcProvider.getBlock("latest");
      setChainTime(block.timestamp);
      await finalizeProject(projectId);
      alert(`已快进 ${daysNeeded} 天 → 项目已结算！`);
      await loadData();
    } catch (err) {
      alert("快进失败: " + (err.reason || err.message));
    } finally {
      setActionLoading("");
    }
  };

  const handleCompleteMilestone = async (index) => {
    setActionLoading(`milestone_${index}`);
    try {
      await completeMilestone(projectId, index);
      alert("里程碑已完成！");
      await loadData();
    } catch (error) {
      alert("完成里程碑失败: " + (error.reason || error.message));
    } finally {
      setActionLoading("");
    }
  };

  if (loading) {
    return <div style={styles.loading}>加载中...</div>;
  }

  if (error) {
    return (
      <div style={styles.container}>
        <p style={{ color: "#e53e3e", fontSize: "16px" }}>❌ {error}</p>
        <button onClick={() => setCurrentView("home")} style={styles.backBtn}>
          返回列表
        </button>
      </div>
    );
  }

  if (!project) {
    return (
      <div style={styles.container}>
        <p>项目不存在</p>
        <button onClick={() => setCurrentView("home")} style={styles.backBtn}>
          返回列表
        </button>
      </div>
    );
  }

  const status = STATUS_MAP[project.status];
  const goalEth = ethers.utils.formatEther(project.goal);
  const totalRaised = project.currentBalance.add(project.totalReleased);
  const raisedEth = ethers.utils.formatEther(totalRaised);
  const releasedEth = ethers.utils.formatEther(project.totalReleased);
  const progress = project.goal.gt(0)
    ? Math.min(
        totalRaised.mul(10000).div(project.goal).toNumber() / 100, 100
      )
    : 0;
  const releasedProgress = project.goal.gt(0)
    ? Math.min(
        project.totalReleased.mul(10000).div(project.goal).toNumber() / 100, 100
      )
    : 0;
  const isDeadlinePassed = chainTime > project.deadline.toNumber();
  const daysLeft = Math.max(0, Math.ceil((project.deadline.toNumber() - chainTime) / 86400));
  const isCreator = account && account.toLowerCase() === project.creator.toLowerCase();
  const deadlineDate = new Date(project.deadline.toNumber() * 1000);

  return (
    <div style={styles.container}>
      <button onClick={() => setCurrentView("home")} style={styles.backBtn}>
        ← 返回列表
      </button>

      <div style={styles.main}>
        {/* 项目信息 */}
        <div style={styles.header}>
          <div>
            <span style={styles.projectId}>项目 #{project.id.toNumber()}</span>
            <h1 style={styles.name}>{project.name}</h1>
          </div>
          <span
            style={{
              ...styles.statusBadge,
              backgroundColor: status.bg,
              color: status.color,
            }}
          >
            {status.label}
          </span>
        </div>

        <p style={styles.description}>{project.description}</p>

        <div style={styles.meta}>
          <span>发起人: {project.creator.substring(0, 10)}...</span>
          <span>创建时间: {new Date(project.createdAt.toNumber() * 1000).toLocaleDateString()}</span>
          <span>截止时间: {deadlineDate.toLocaleDateString()}</span>
        </div>

        {/* 进度条 */}
        <div style={styles.progressSection}>
          <div style={{ ...styles.progressBar, position: "relative" }}>
            <div style={{ ...styles.progressFill, width: `${progress}%` }} />
            {releasedProgress > 0 && (
              <div style={{
                width: `${releasedProgress}%`,
                height: "100%",
                background: "linear-gradient(90deg, #ed8936, #e53e3e)",
                borderRadius: "6px",
                position: "absolute", top: 0, left: 0,
              }} />
            )}
          </div>
          <div style={styles.progressStats}>
            <div>
              <span style={styles.raisedValue}>{Number(raisedEth).toFixed(2)} ETH</span>
              <span style={styles.raisedLabel}>
                已筹集{project.totalReleased.gt(0) ? ` (含已释放 ${Number(releasedEth).toFixed(2)})` : ""}
              </span>
            </div>
            <div>
              <span style={styles.goalValue}>{Number(goalEth).toFixed(2)} ETH</span>
              <span style={styles.goalLabel}>目标金额</span>
            </div>
            <div>
              <span style={styles.progressValue}>{progress.toFixed(1)}%</span>
              <span style={styles.progressLabel}>完成度</span>
            </div>
          </div>
        </div>

        {/* 时间信息 */}
        <div style={styles.timeInfo}>
          {isDeadlinePassed
            ? "⏰ 项目已截止"
            : `⏳ 剩余 ${daysLeft} 天`}
          {" | "}👥 {project.contributorCount.toNumber()} 位支持者
          {project.totalReleased.gt(0) && (
            <>{" | "}💸 已释放: {ethers.utils.formatEther(project.totalReleased)} ETH</>
          )}
        </div>

        {/* 操作按钮区 */}
        <div style={styles.actions}>
          {project.status === 0 && !isDeadlinePassed && account && (
            <div style={styles.contributeBox}>
              <input
                type="number"
                value={contributionAmount}
                onChange={(e) => setContributionAmount(e.target.value)}
                placeholder="输入捐款金额 (ETH)"
                step="0.01"
                min="0.01"
                style={styles.contributeInput}
              />
              <button
                onClick={handleContribute}
                disabled={actionLoading === "contribute"}
                style={styles.contributeBtn}
              >
                {actionLoading === "contribute" ? "处理中..." : "💝 捐款支持"}
              </button>
            </div>
          )}

          {project.status === 0 && !isDeadlinePassed && (
            <button
              onClick={handleFastForward}
              disabled={actionLoading === "fastforward"}
              style={styles.fastForwardBtn}
            >
              {actionLoading === "fastforward" ? "处理中..." : "⏩ 快进到截止日期"}
            </button>
          )}

          {project.status === 0 && isDeadlinePassed && (
            <button
              onClick={handleFinalize}
              disabled={actionLoading === "finalize"}
              style={styles.finalizeBtn}
            >
              {actionLoading === "finalize" ? "处理中..." : "📊 结算项目"}
            </button>
          )}

          {isCreator && (project.status === 1 || (
            milestones && milestones.statuses && milestones.statuses.some(s => s === 1)
          )) && (
            <button
              onClick={handleClaimFunds}
              disabled={actionLoading === "claim"}
              style={styles.claimBtn}
            >
              {actionLoading === "claim" ? "处理中..." : "💰 提取资金"}
            </button>
          )}

          {project.status === 2 && userContribution && userContribution.gt(0) && (
            <button
              onClick={handleRefund}
              disabled={actionLoading === "refund"}
              style={styles.refundBtn}
            >
              {actionLoading === "refund" ? "处理中..." : "↩️ 退款"}
            </button>
          )}

          {userContribution && userContribution.gt(0) && (
            <div style={styles.myContribution}>
              我的捐款: {ethers.utils.formatEther(userContribution)} ETH
            </div>
          )}
        </div>

        {/* 里程碑 */}
        {milestones && milestones.descriptions && milestones.descriptions.length > 0 && (
          <div style={styles.section}>
            <h3 style={styles.sectionTitle}>🎯 里程碑</h3>
            <div style={styles.milestoneList}>
              {milestones.descriptions.map((desc, i) => {
                const ms = MS_STATUS_MAP[milestones.statuses[i]];
                return (
                  <div key={i} style={styles.milestoneItem}>
                    <div style={styles.milestoneInfo}>
                      <span style={styles.milestoneNum}>#{i + 1}</span>
                      <span>{desc}</span>
                      <span style={{ color: ms.color, fontWeight: "bold" }}>
                        {ms.label}
                      </span>
                    </div>
                    <div style={styles.milestoneDetail}>
                      <span>
                        金额: {ethers.utils.formatEther(milestones.amounts[i])} ETH
                      </span>
                      <span>
                        截止: {new Date(milestones.deadlines[i].toNumber() * 1000).toLocaleDateString()}
                      </span>
                      {isCreator && milestones.statuses[i] === 0 && (
                        project.currentBalance.gte(milestones.amounts[i]) ? (
                          <button
                            onClick={() => handleCompleteMilestone(i)}
                            disabled={actionLoading === `milestone_${i}`}
                            style={styles.msCompleteBtn}
                          >
                            ✅ 确认完成（提取30%）
                          </button>
                        ) : (
                          <span style={{ fontSize: "12px", color: "#ed8936" }}>
                            还需 {ethers.utils.formatEther(milestones.amounts[i].sub(project.currentBalance))} ETH 达标
                          </span>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 捐赠者列表 */}
        <div style={styles.section}>
          <h3 style={styles.sectionTitle}>👥 捐赠者列表</h3>
          {contributors.addrs.length === 0 ? (
            <p style={styles.noData}>暂无捐赠</p>
          ) : (
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>地址</th>
                  <th style={styles.th}>金额</th>
                  <th style={styles.th}>早鸟</th>
                </tr>
              </thead>
              <tbody>
                {contributors.addrs.map((addr, i) => (
                  <tr key={i} style={styles.tr}>
                    <td style={styles.td}>
                      {addr.substring(0, 8)}...{addr.substring(36)}
                    </td>
                    <td style={styles.td}>
                      {ethers.utils.formatEther(contributors.amounts[i])} ETH
                    </td>
                    <td style={styles.td}>
                      {i < 3 ? "🌟 早鸟" : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    maxWidth: "900px",
    margin: "0 auto",
    padding: "30px 20px",
  },
  loading: {
    textAlign: "center",
    padding: "60px",
    fontSize: "18px",
  },
  backBtn: {
    padding: "8px 16px",
    background: "#edf2f7",
    color: "#4a5568",
    border: "none",
    borderRadius: "8px",
    cursor: "pointer",
    fontSize: "14px",
    marginBottom: "20px",
  },
  main: {
    background: "#fff",
    borderRadius: "16px",
    padding: "32px",
    boxShadow: "0 2px 12px rgba(0,0,0,0.1)",
    border: "1px solid #e2e8f0",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "16px",
  },
  projectId: {
    fontSize: "12px",
    color: "#a0aec0",
  },
  name: {
    fontSize: "28px",
    color: "#1a202c",
    margin: "4px 0 0 0",
  },
  statusBadge: {
    padding: "6px 14px",
    borderRadius: "14px",
    fontSize: "14px",
    fontWeight: "bold",
    whiteSpace: "nowrap",
  },
  description: {
    fontSize: "15px",
    color: "#4a5568",
    lineHeight: "1.7",
    marginBottom: "16px",
    whiteSpace: "pre-wrap",
  },
  meta: {
    display: "flex",
    gap: "20px",
    fontSize: "12px",
    color: "#a0aec0",
    marginBottom: "24px",
    flexWrap: "wrap",
  },
  progressSection: {
    marginBottom: "12px",
  },
  progressBar: {
    height: "12px",
    background: "#edf2f7",
    borderRadius: "6px",
    marginBottom: "16px",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    background: "linear-gradient(90deg, #667eea, #764ba2)",
    borderRadius: "6px",
    transition: "width 0.5s",
  },
  progressStats: {
    display: "flex",
    justifyContent: "space-around",
    textAlign: "center",
  },
  raisedValue: {
    fontSize: "20px",
    fontWeight: "bold",
    color: "#667eea",
    display: "block",
  },
  raisedLabel: { fontSize: "12px", color: "#a0aec0" },
  goalValue: {
    fontSize: "20px",
    fontWeight: "bold",
    color: "#4a5568",
    display: "block",
  },
  goalLabel: { fontSize: "12px", color: "#a0aec0" },
  progressValue: {
    fontSize: "20px",
    fontWeight: "bold",
    color: "#38a169",
    display: "block",
  },
  progressLabel: { fontSize: "12px", color: "#a0aec0" },
  timeInfo: {
    textAlign: "center",
    padding: "12px",
    background: "#f7fafc",
    borderRadius: "8px",
    fontSize: "14px",
    color: "#4a5568",
    marginBottom: "20px",
  },
  actions: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    marginBottom: "24px",
    padding: "20px",
    background: "#f7fafc",
    borderRadius: "12px",
  },
  contributeBox: {
    display: "flex",
    gap: "10px",
  },
  contributeInput: {
    flex: 1,
    padding: "12px 16px",
    border: "2px solid #667eea",
    borderRadius: "10px",
    fontSize: "16px",
    outline: "none",
  },
  contributeBtn: {
    padding: "12px 28px",
    background: "linear-gradient(135deg, #667eea, #764ba2)",
    color: "#fff",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "15px",
    fontWeight: "bold",
    whiteSpace: "nowrap",
  },
  finalizeBtn: {
    padding: "14px",
    background: "#dd6b20",
    color: "#fff",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "15px",
    fontWeight: "bold",
  },
  fastForwardBtn: {
    padding: "10px 14px",
    background: "linear-gradient(135deg, #805ad5, #d53f8c)",
    color: "#fff",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "bold",
    width: "100%",
  },
  claimBtn: {
    padding: "14px",
    background: "#38a169",
    color: "#fff",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "15px",
    fontWeight: "bold",
  },
  refundBtn: {
    padding: "14px",
    background: "#e53e3e",
    color: "#fff",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "15px",
    fontWeight: "bold",
  },
  myContribution: {
    textAlign: "center",
    fontSize: "14px",
    color: "#4a5568",
    fontWeight: "bold",
  },
  section: {
    marginTop: "24px",
    borderTop: "1px solid #e2e8f0",
    paddingTop: "20px",
  },
  sectionTitle: {
    fontSize: "18px",
    color: "#2d3748",
    marginBottom: "16px",
  },
  milestoneList: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
  milestoneItem: {
    padding: "12px",
    background: "#f7fafc",
    borderRadius: "8px",
    border: "1px solid #e2e8f0",
  },
  milestoneInfo: {
    display: "flex",
    gap: "12px",
    alignItems: "center",
    fontSize: "14px",
  },
  milestoneNum: {
    fontWeight: "bold",
    color: "#667eea",
  },
  milestoneDetail: {
    display: "flex",
    gap: "16px",
    fontSize: "12px",
    color: "#718096",
    marginTop: "8px",
    alignItems: "center",
    flexWrap: "wrap",
  },
  msCompleteBtn: {
    padding: "4px 12px",
    background: "#38a169",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "12px",
  },
  noData: {
    color: "#a0aec0",
    fontSize: "14px",
    textAlign: "center",
    padding: "20px",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
  },
  th: {
    textAlign: "left",
    padding: "10px 12px",
    borderBottom: "2px solid #e2e8f0",
    fontSize: "13px",
    color: "#718096",
  },
  tr: {
    borderBottom: "1px solid #edf2f7",
  },
  td: {
    padding: "10px 12px",
    fontSize: "13px",
    color: "#4a5568",
    fontFamily: "monospace",
  },
};
