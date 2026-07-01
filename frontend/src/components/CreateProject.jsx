import { useState } from "react";
import { useWeb3 } from "../context/Web3Context";

export default function CreateProject({ setCurrentView }) {
  const { createProject, account } = useWeb3();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [goal, setGoal] = useState("");
  const [duration, setDuration] = useState("30");
  const [submitting, setSubmitting] = useState(false);
  const [txHash, setTxHash] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!account) {
      alert("连接已断开，请刷新页面！");
      return;
    }
    setSubmitting(true);
    try {
      const receipt = await createProject(
        name, description, parseFloat(goal), parseInt(duration)
      );
      setTxHash(receipt.transactionHash);
      alert(`项目创建成功！\nGas 消耗: ${receipt.gasUsed.toString()}`);
      setTimeout(() => setCurrentView("home"), 1500);
    } catch (error) {
      alert("创建失败: " + (error.reason || error.message));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.formWrapper}>
        <h2 style={styles.title}>🚀 发起众筹项目</h2>
        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>项目名称 *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)}
              placeholder="例如：救助流浪猫" style={styles.input} required />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>项目描述 *</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="详细描述你的项目..."
              style={{ ...styles.input, height: "100px", resize: "vertical" }} required />
          </div>
          <div style={styles.row}>
            <div style={styles.field}>
              <label style={styles.label}>目标金额 (ETH) *</label>
              <input type="number" value={goal} onChange={(e) => setGoal(e.target.value)}
                placeholder="10" step="0.01" min="0.01" style={styles.input} required />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>持续时间 (天) *</label>
              <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)}
                placeholder="30" min="1" style={styles.input} required />
            </div>
          </div>

          <button type="submit" disabled={submitting || !account}
            style={{ ...styles.submitBtn, opacity: submitting ? 0.7 : 1 }}>
            {submitting ? "提交中..." : "发起众筹"}
          </button>

          {txHash && (
            <div style={styles.success}>
              ✅ 交易哈希: {txHash.substring(0, 20)}...
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

const styles = {
  container: { maxWidth: "700px", margin: "0 auto", padding: "30px 20px" },
  formWrapper: { background: "#fff", borderRadius: "16px", padding: "32px", boxShadow: "0 2px 12px rgba(0,0,0,0.1)", border: "1px solid #e2e8f0" },
  title: { fontSize: "24px", color: "#2d3748", marginBottom: "24px", textAlign: "center" },
  form: { display: "flex", flexDirection: "column", gap: "16px" },
  field: { display: "flex", flexDirection: "column", flex: 1 },
  label: { fontSize: "14px", fontWeight: "bold", color: "#4a5568", marginBottom: "6px" },
  input: { padding: "10px 14px", border: "2px solid #e2e8f0", borderRadius: "8px", fontSize: "14px", outline: "none" },
  row: { display: "flex", gap: "16px" },
  submitBtn: { padding: "14px", background: "linear-gradient(135deg, #667eea, #764ba2)", color: "#fff", border: "none", borderRadius: "12px", cursor: "pointer", fontSize: "16px", fontWeight: "bold", marginTop: "8px" },
  success: { padding: "12px", background: "#c6f6d5", color: "#276749", borderRadius: "8px", fontSize: "13px", wordBreak: "break-all" },
};
