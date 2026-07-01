import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../context/Web3Context";

const STATUS_MAP = {
  0: { label: "进行中", color: "#38a169", bg: "#c6f6d5" },
  1: { label: "已成功", color: "#2b6cb0", bg: "#bee3f8" },
  2: { label: "已失败", color: "#c53030", bg: "#fed7d7" },
};

export default function ProjectList({ setCurrentView, setSelectedProjectId }) {
  const { getAllProjects, account, finalizeProject, contract } = useWeb3();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    const data = await getAllProjects();
    setProjects(data);
    setLoading(false);
  }, [getAllProjects]);

  useEffect(() => {
    loadProjects();
    const interval = setInterval(loadProjects, 10000);
    return () => clearInterval(interval);
  }, [loadProjects]);

  const handleFinalize = async (projectId) => {
    try {
      await finalizeProject(projectId);
      await loadProjects();
    } catch (error) {
      alert("结算失败: " + (error.reason || error.message));
    }
  };

  const now = Math.floor(Date.now() / 1000);

  if (loading) {
    return <div style={styles.loading}>加载中...</div>;
  }

  if (projects.length === 0) {
    return (
      <div style={styles.container}>
        <h2 style={styles.title}>📋 众筹项目列表</h2>
        <div style={styles.empty}>
          <p>暂无项目</p>
          {account && (
            <button
              onClick={() => setCurrentView("create")}
              style={styles.createBtn}
            >
              发起第一个项目
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h2 style={styles.title}>📋 众筹项目列表</h2>
        {account && (
          <button
            onClick={() => setCurrentView("create")}
            style={styles.createBtn}
          >
            + 发起新项目
          </button>
        )}
      </div>
      <div style={styles.grid}>
        {projects.map((project) => {
          const status = STATUS_MAP[project.status];
          const goalEth = ethers.utils.formatEther(project.goal);
          const raisedEth = ethers.utils.formatEther(project.currentBalance);
          const progress = project.goal.gt(0)
            ? Math.min(
                project.currentBalance
                  .mul(10000)
                  .div(project.goal)
                  .toNumber() / 100,
                100
              )
            : 0;
          const isDeadlinePassed = now > project.deadline;
          const daysLeft = Math.max(
            0,
            Math.ceil((project.deadline - now) / 86400)
          );

          return (
            <div
              key={project.id}
              style={styles.card}
              onClick={() => {
                setSelectedProjectId(project.id);
                setCurrentView("detail");
              }}
            >
              <div style={styles.cardHeader}>
                <span style={styles.projectId}>#{project.id}</span>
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
              <h3 style={styles.projectName}>{project.name}</h3>
              <p style={styles.description}>
                {project.description.length > 80
                  ? project.description.substring(0, 80) + "..."
                  : project.description}
              </p>
              <div style={styles.progressBar}>
                <div
                  style={{
                    ...styles.progressFill,
                    width: `${progress}%`,
                    backgroundColor:
                      progress >= 100 ? "#38a169" : "#667eea",
                  }}
                />
              </div>
              <div style={styles.stats}>
                <div style={styles.stat}>
                  <span style={styles.statValue}>{Number(raisedEth).toFixed(2)} ETH</span>
                  <span style={styles.statLabel}>
                    已筹 / {Number(goalEth).toFixed(2)} ETH
                  </span>
                </div>
                <div style={styles.stat}>
                  <span style={styles.statValue}>{progress.toFixed(1)}%</span>
                  <span style={styles.statLabel}>进度</span>
                </div>
              </div>
              <div style={styles.footer}>
                <span>
                  {isDeadlinePassed ? "已截止" : `剩余 ${daysLeft} 天`}
                </span>
                <span>👥 {project.contributorCount} 人</span>
              </div>
              {project.status === 0 && isDeadlinePassed && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleFinalize(project.id);
                  }}
                  style={styles.finalizeBtn}
                >
                  结算项目
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const styles = {
  container: {
    maxWidth: "1200px",
    margin: "0 auto",
    padding: "30px 20px",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "24px",
  },
  title: {
    fontSize: "28px",
    color: "#2d3748",
    margin: 0,
  },
  createBtn: {
    padding: "12px 24px",
    background: "linear-gradient(135deg, #667eea, #764ba2)",
    color: "#fff",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "15px",
    fontWeight: "bold",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(350px, 1fr))",
    gap: "20px",
  },
  card: {
    background: "#fff",
    borderRadius: "16px",
    padding: "24px",
    boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
    cursor: "pointer",
    transition: "transform 0.2s, box-shadow 0.2s",
    border: "1px solid #e2e8f0",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "12px",
  },
  projectId: {
    fontSize: "12px",
    color: "#a0aec0",
  },
  statusBadge: {
    padding: "3px 10px",
    borderRadius: "12px",
    fontSize: "12px",
    fontWeight: "bold",
  },
  projectName: {
    fontSize: "18px",
    color: "#1a202c",
    marginBottom: "8px",
  },
  description: {
    fontSize: "13px",
    color: "#718096",
    marginBottom: "16px",
    lineHeight: "1.5",
  },
  progressBar: {
    height: "8px",
    background: "#edf2f7",
    borderRadius: "4px",
    marginBottom: "12px",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: "4px",
    transition: "width 0.5s",
  },
  stats: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: "12px",
  },
  stat: {
    textAlign: "center",
  },
  statValue: {
    fontSize: "16px",
    fontWeight: "bold",
    color: "#2d3748",
    display: "block",
  },
  statLabel: {
    fontSize: "11px",
    color: "#a0aec0",
  },
  footer: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: "12px",
    color: "#718096",
    borderTop: "1px solid #e2e8f0",
    paddingTop: "12px",
  },
  finalizeBtn: {
    width: "100%",
    marginTop: "12px",
    padding: "10px",
    background: "#ed8936",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "bold",
  },
  loading: {
    textAlign: "center",
    padding: "60px",
    fontSize: "18px",
    color: "#718096",
  },
  empty: {
    textAlign: "center",
    padding: "60px",
    color: "#718096",
  },
};
