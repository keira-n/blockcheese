import StatsWheel from "../components/Statswheel";

interface DashboardProps {
    activeStat: string | null;
    setActiveStat: (stat: string | null) => void;
    isSepolia: boolean;
    chainId: string | null;
    account: string | null;
    roleLoading: boolean;
    roleDisplay: string;
    roleError: string;
}

function Dashboard({
                       activeStat,
                       setActiveStat,
                       isSepolia,
                       chainId,
                       account,
                       roleLoading,
                       roleDisplay,
                       roleError
                   }: DashboardProps) {
    const shortenedAccount = account
        ? `${account.slice(0, 6)}...${account.slice(-4)}`
        : "";

    const displayedChainId = chainId
        ? Number.parseInt(
            chainId,
            chainId.startsWith("0x") ? 16 : 10
        )
        : "Unknown";

    return (
        <>
            <section className="welcome-section">
                <div>
                    <span className="eyebrow">
                        SUPPLY CHAIN OVERVIEW
                    </span>

                    <h1>Welcome to BlockCheese</h1>

                    <p>
                        Manage and track cheese products throughout
                        the entire supply chain.
                    </p>
                </div>

                <div className="welcome-decoration">
                    BC
                </div>
            </section>

            <StatsWheel
                activeStat={activeStat}
                setActiveStat={setActiveStat}
            />

            <section className="dashboard-grid">
                <div className="panel activity-panel">
                    <div className="panel-header">
                        <div>
                            <h3>Supply Chain Activity</h3>
                            <p>
                                Overview of recent operations
                            </p>
                        </div>

                        <span className="panel-icon">
                            ACTIVITY
                        </span>
                    </div>

                    <div className="empty-state">
                        <div className="empty-icon">--</div>

                        <h4>No activity yet</h4>

                        <p>
                            Supply chain activities will appear
                            here once transactions are recorded.
                        </p>
                    </div>
                </div>

                <div className="panel network-panel">
                    <div className="panel-header">
                        <div>
                            <h3>Blockchain Network</h3>
                            <p>Current network information</p>
                        </div>
                    </div>

                    <div className="network-info">
                        <div>
                            <span>Network</span>
                            <strong>
                                {isSepolia
                                    ? "Ethereum Sepolia"
                                    : "Not on Sepolia"}
                            </strong>
                        </div>

                        <div>
                            <span>Chain ID</span>
                            <strong>{displayedChainId}</strong>
                        </div>

                        <div>
                            <span>Smart Contracts</span>
                            <strong>5 Deployed</strong>
                        </div>

                        <div>
                            <span>Connection</span>
                            <strong
                                className={
                                    account && isSepolia
                                        ? "connected"
                                        : "disconnected"
                                }
                            >
                                {!account
                                    ? "Wallet not connected"
                                    : isSepolia
                                        ? shortenedAccount
                                        : "Wrong network"}
                            </strong>
                        </div>

                        <div>
                            <span>Participant Role</span>
                            <strong>
                                {!account
                                    ? "Connect wallet"
                                    : !isSepolia
                                        ? "Switch to Sepolia"
                                        : roleLoading
                                            ? "Checking..."
                                            : roleDisplay}
                            </strong>
                        </div>

                        {roleError && (
                            <div>
                                <span>Role Status</span>
                                <strong className="disconnected">
                                    {roleError}
                                </strong>
                            </div>
                        )}
                    </div>
                </div>
            </section>
        </>
    );
}

export default Dashboard;
