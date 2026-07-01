import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../context/Web3Context";

export default function Navbar({ currentView, setCurrentView }) {
  const { account, accountIndex, accountsList, switchAccount } = useWeb3();
  const [balance, setBalance] = useState("0");

  const shortAddress = account
    ? `${account.substring(0, 6)}...${account.substring(38)}`
    : "";

  // 获取当前账户余额
  useEffect(() => {
    if (!account) return;
    const fetchBalance = async () => {
      const rpcProvider = new ethers.providers.JsonRpcProvider("http://127.0.0.1:8545");
      const bal = await rpcProvider.getBalance(account);
      setBalance(ethers.utils.formatEther(bal));
    };
    fetchBalance();
    // 每5秒刷新余额
    const interval = setInterval(fetchBalance, 5000);
    return () => clearInterval(interval);
  }, [account]);

  const handleAccountChange = (e) => {
    const index = parseInt(e.target.value);
    switchAccount(index);
  };

  return (
    <nav style={styles.nav}>
      <div style={styles.container}>
        <h1
          style={styles.logo}
          onClick={() => setCurrentView("home")}
        >
          🏦 区块链众筹
        </h1>

        <div style={styles.navLinks}>
          <button
            onClick={() => setCurrentView("home")}
            style={{
              ...styles.navBtn,
              backgroundColor: currentView === "home" ? "#4a5568" : "transparent",
            }}
          >
            项目列表
          </button>
          <button
            onClick={() => setCurrentView("create")}
            style={{
              ...styles.navBtn,
              backgroundColor: currentView === "create" ? "#4a5568" : "transparent",
            }}
          >
            发起项目
          </button>
        </div>

        <div style={styles.accountSection}>
          <div style={styles.balanceBox}>
            💰 {Number(balance).toFixed(2)} ETH
          </div>
          <span style={styles.statusDot}></span>
          <span style={styles.connectedLabel}>已连接</span>
          <select
            value={accountIndex}
            onChange={handleAccountChange}
            style={styles.accountSelect}
          >
            {accountsList.map((acc) => (
              <option key={acc.index} value={acc.index}>
                {acc.label}
              </option>
            ))}
          </select>
          <span style={styles.address}>{shortAddress}</span>
          <span style={styles.chainBadge}>Hardhat 本地链</span>
        </div>
      </div>
    </nav>
  );
}

const styles = {
  nav: {
    background: "linear-gradient(135deg, #1a202c, #2d3748)",
    color: "#fff",
    padding: "12px 0",
    boxShadow: "0 4px 6px rgba(0,0,0,0.3)",
    position: "sticky",
    top: 0,
    zIndex: 100,
  },
  container: {
    maxWidth: "1200px",
    margin: "0 auto",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "0 20px",
  },
  logo: {
    fontSize: "22px",
    fontWeight: "bold",
    cursor: "pointer",
    margin: 0,
    color: "#f6e05e",
  },
  navLinks: {
    display: "flex",
    gap: "8px",
  },
  navBtn: {
    padding: "8px 16px",
    border: "1px solid #4a5568",
    borderRadius: "8px",
    color: "#fff",
    cursor: "pointer",
    fontSize: "14px",
    transition: "all 0.2s",
    background: "transparent",
  },
  accountSection: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
  },
  balanceBox: {
    fontSize: "14px",
    fontWeight: "bold",
    color: "#f6e05e",
    padding: "6px 14px",
    background: "rgba(246,224,94,0.1)",
    borderRadius: "8px",
    border: "1px solid rgba(246,224,94,0.3)",
  },
  statusDot: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "#38a169",
    display: "inline-block",
  },
  connectedLabel: {
    fontSize: "12px",
    color: "#38a169",
    fontWeight: "bold",
  },
  accountSelect: {
    padding: "6px 10px",
    borderRadius: "6px",
    border: "1px solid #4a5568",
    background: "#2d3748",
    color: "#fff",
    fontSize: "13px",
    cursor: "pointer",
    outline: "none",
  },
  address: {
    fontSize: "13px",
    color: "#a0aec0",
    fontFamily: "monospace",
  },
  chainBadge: {
    fontSize: "11px",
    padding: "4px 10px",
    background: "#38a169",
    borderRadius: "10px",
    color: "#fff",
    fontWeight: "bold",
  },
};
