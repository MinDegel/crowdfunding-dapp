import { useState } from "react";
import { Web3Provider } from "./context/Web3Context";
import Navbar from "./components/Navbar";
import ProjectList from "./components/ProjectList";
import CreateProject from "./components/CreateProject";
import ProjectDetail from "./components/ProjectDetail";

function AppContent() {
  const [currentView, setCurrentView] = useState("home");
  const [selectedProjectId, setSelectedProjectId] = useState(null);

  const renderView = () => {
    switch (currentView) {
      case "home":
        return (
          <ProjectList
            setCurrentView={setCurrentView}
            setSelectedProjectId={setSelectedProjectId}
          />
        );
      case "create":
        return <CreateProject setCurrentView={setCurrentView} />;
      case "detail":
        return (
          <ProjectDetail
            projectId={selectedProjectId}
            setCurrentView={setCurrentView}
          />
        );
      default:
        return (
          <ProjectList
            setCurrentView={setCurrentView}
            setSelectedProjectId={setSelectedProjectId}
          />
        );
    }
  };

  return (
    <div className="app">
      <Navbar currentView={currentView} setCurrentView={setCurrentView} />
      <main style={{ minHeight: "70vh" }}>{renderView()}</main>
      <footer style={footerStyle}>
        <p style={{ margin: 0, color: "#a0aec0" }}>
          © 2026 区块链期末大作业 - 众筹融资系统 Crowdfunding DApp
        </p>
        <p style={{ fontSize: "12px", color: "#718096", margin: "4px 0 0 0" }}>
          基于 Ethereum + Hardhat + React 构建 | 合约:
          0x5FbDB2315678afecb367f032d93F642f64180aa3
        </p>
      </footer>
    </div>
  );
}

function App() {
  return (
    <Web3Provider>
      <AppContent />
    </Web3Provider>
  );
}

const footerStyle = {
  textAlign: "center",
  padding: "20px",
  borderTop: "1px solid #e2e8f0",
  marginTop: "40px",
};

export default App;
