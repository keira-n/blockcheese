import { useEffect, useState } from "react";
import "./index.css";

interface EthereumProvider {
    request: (args: {
        method: string;
        params?: unknown[];
    }) => Promise<unknown>;
    on?: (
        event: string,
        callback: (...args: unknown[]) => void
    ) => void;
    removeListener?: (
        event: string,
        callback: (...args: unknown[]) => void
    ) => void;
}

const SEPOLIA_CHAIN_ID = 11155111;
const SEPOLIA_CHAIN_HEX = "0xaa36a7";

function App() {
    const [activePage, setActivePage] = useState("Dashboard");
    const [activeStat, setActiveStat] = useState<string | null>(null);

    const [account, setAccount] = useState<string | null>(null);
    const [chainId, setChainId] = useState<string | null>(null);
    const [isConnecting, setIsConnecting] = useState(false);
    const [walletError, setWalletError] = useState("");

    const ethereum = (
        window as Window & { ethereum?: EthereumProvider }
    ).ethereum;

    const isSepolia =
        chainId !== null &&
        Number.parseInt(chainId, chainId.startsWith("0x") ? 16 : 10) ===
        SEPOLIA_CHAIN_ID;

    // Detect an existing wallet connection and listen for changes.
    useEffect(() => {
        if (!ethereum) return;

        let mounted = true;

        const handleAccountsChanged = (...args: unknown[]) => {
            if (!mounted) return;

            const accounts = args[0] as string[];

            setAccount(accounts.length > 0 ? accounts[0] : null);
            setWalletError("");
        };

        const handleChainChanged = (...args: unknown[]) => {
            if (!mounted) return;

            setChainId(args[0] as string);
            setWalletError("");
        };

        ethereum.request({ method: "eth_accounts" })
            .then((result) => {
                if (!mounted) return;

                const accounts = result as string[];
                setAccount(accounts.length > 0 ? accounts[0] : null);
            })
            .catch(() => {
                // No existing wallet connection.
            });

        ethereum.request({ method: "eth_chainId" })
            .then((result) => {
                if (mounted) setChainId(result as string);
            })
            .catch(() => {
                // Network information unavailable.
            });

        ethereum.on?.("accountsChanged", handleAccountsChanged);
        ethereum.on?.("chainChanged", handleChainChanged);

        return () => {
            mounted = false;

            ethereum.removeListener?.(
                "accountsChanged",
                handleAccountsChanged
            );

            ethereum.removeListener?.(
                "chainChanged",
                handleChainChanged
            );
        };
    }, []);

    // Connect MetaMask.
    const connectWallet = async () => {
        if (!ethereum) {
            setWalletError(
                "MetaMask was not detected. Please install MetaMask."
            );
            return;
        }

        try {
            setIsConnecting(true);
            setWalletError("");

            const accounts = await ethereum.request({
                method: "eth_requestAccounts"
            }) as string[];

            if (accounts.length > 0) {
                setAccount(accounts[0]);
            }

            const currentChain = await ethereum.request({
                method: "eth_chainId"
            }) as string;

            setChainId(currentChain);
        } catch (error) {
            const walletError = error as { code?: number };

            if (walletError.code === 4001) {
                setWalletError("Wallet connection was rejected.");
            } else {
                setWalletError("Unable to connect to MetaMask.");
            }
        } finally {
            setIsConnecting(false);
        }
    };

    // Switch MetaMask to Ethereum Sepolia.
    const switchToSepolia = async () => {
        if (!ethereum) return;

        try {
            setWalletError("");

            await ethereum.request({
                method: "wallet_switchEthereumChain",
                params: [
                    { chainId: SEPOLIA_CHAIN_HEX }
                ]
            });

            setChainId(SEPOLIA_CHAIN_HEX);
        } catch (error) {
            const walletError = error as { code?: number };

            if (walletError.code === 4001) {
                setWalletError("Network switch was rejected.");
            } else {
                setWalletError(
                    "Unable to switch networks. Please select Sepolia in MetaMask."
                );
            }
        }
    };

    const handleWalletClick = () => {
        if (!account) {
            connectWallet();
        } else if (!isSepolia) {
            switchToSepolia();
        }
    };

    const pages = [
        "Dashboard",
        "Farmer",
        "Cheesemaker",
        "Distributor",
        "Retailer",
        "Traceability"
    ];

    const stats = [
        {
            title: "Milk Batches",
            value: "0",
            description: "Registered milk batches",
            icon: "",
            colour: "#874354",
            path: "M220 220 L220 12 A208 208 0 0 0 12 220 Z",
            x: 115,
            y: 105,
        },
        {
            title: "Cheese Batches",
            value: "0",
            description: "Produced cheese batches",
            icon: "",
            colour: "#a76550",
            path: "M220 220 L220 12 A208 208 0 0 1 428 220 Z",
            x: 325,
            y: 105,
        },
        {
            title: "Shipments",
            value: "0",
            description: "Active shipments",
            icon: "",
            colour: "#765044",
            path: "M220 220 L428 220 A208 208 0 0 1 220 428 Z",
            x: 325,
            y: 335
        },
        {
            title: "Retail Products",
            value: "0",
            description: "Products available",
            icon: "",
            colour: "#a1844f",
            path: "M220 220 L220 428 A208 208 0 0 1 12 220 Z",
            x: 115,
            y: 335,
        }
    ];

    const navigationIcons: Record<string, string> = {
        Dashboard: "",
        Farmer: "",
        Cheesemaker: "",
        Distributor: "",
        Retailer: "",
        Traceability: ""
    };

    const selectedStat = stats.find(
        (stat) => stat.title === activeStat
    );

    const shortenedAccount = account
        ? `${account.slice(0, 6)}...${account.slice(-4)}`
        : "";

    return (
        <div className="app">
            <aside className="sidebar">
                <div className="brand">
                    <div className="brand-icon">BC</div>

                    <div>
                        <h2>BlockCheese</h2>
                        <p>Supply Chain Management</p>
                    </div>
                </div>

                <div className="nav-section">
                    <span className="nav-label">MAIN MENU</span>

                    <nav>
                        {pages.map((page) => (
                            <button
                                key={page}
                                className={activePage === page ? "active" : ""}
                                onClick={() => setActivePage(page)}
                            >
                                <span className="nav-icon">
                                    {navigationIcons[page]}
                                </span>

                                {page}
                            </button>
                        ))}
                    </nav>
                </div>

                <div className="sidebar-footer">
                    <div className="network-status">
                        <span className="status-dot"></span>

                        <div>
                            <strong>
                                {isSepolia ? "Sepolia Testnet" : "Network Status"}
                            </strong>
                            <small>
                                {isSepolia
                                    ? "Ethereum Network"
                                    : "Check wallet network"}
                            </small>
                        </div>
                    </div>

                    <p>github.com/keira-n</p>
                </div>
            </aside>

            <main className="main">
                <header className="topbar">
                    <div>
                        <span className="breadcrumb">
                            BlockCheese / {activePage}
                        </span>

                        <h2>{activePage}</h2>
                    </div>

                    <div className="topbar-actions">
                        <div className="network-badge">
                            <span className="status-dot"></span>
                            {isSepolia
                                ? "Sepolia"
                                : account
                                    ? "Wrong Network"
                                    : "Not Connected"}
                        </div>

                        <button
                            className="wallet-button"
                            onClick={handleWalletClick}
                            disabled={isConnecting}
                        >
                            {isConnecting
                                ? "Connecting..."
                                : !account
                                    ? "Connect Wallet"
                                    : !isSepolia
                                        ? "Switch to Sepolia"
                                        : shortenedAccount}
                        </button>
                    </div>
                </header>

                {walletError && (
                    <div
                        role="alert"
                        style={{
                            margin: "12px 30px 0",
                            padding: "10px 14px",
                            borderRadius: "8px",
                            background: "#541c31",
                            color: "#f3e8e3",
                            fontSize: "13px"
                        }}
                    >
                        {walletError}
                    </div>
                )}

                <div className="page-content">
                    {activePage === "Dashboard" ? (
                        <>
                            <section className="welcome-section">
                                <div>
                                    <span className="eyebrow">
                                        SUPPLY CHAIN OVERVIEW
                                    </span>

                                    <h1>Welcome to BlockCheese</h1>

                                    <p>
                                        Manage and track cheese products throughout the entire supply chain.
                                    </p>
                                </div>

                                <div className="welcome-decoration">
                                    BC
                                </div>
                            </section>

                            <section className="stats-section">
                                <div className="section-heading">
                                    <div>
                                        <span className="eyebrow">
                                            THE SUPPLY CHAIN
                                        </span>

                                        <h2>Production Overview</h2>
                                    </div>

                                    <span className="section-caption">
                                        LIVE STATISTICS
                                    </span>
                                </div>

                                <div
                                    className="stats-wheel-layout"
                                    onMouseLeave={() => setActiveStat(null)}
                                >
                                    <div className="stats-wheel">
                                        <svg
                                            viewBox="0 0 440 440"
                                            className="stats-chart"
                                            role="group"
                                            aria-label="Supply chain statistics"
                                        >
                                            {stats.map((stat) => (
                                                <g key={stat.title}>
                                                    <path
                                                        d={stat.path}
                                                        fill={stat.colour}
                                                        stroke="#241d1b"
                                                        strokeWidth="4"
                                                        className={
                                                            activeStat === stat.title
                                                                ? "stat-segment selected"
                                                                : "stat-segment"
                                                        }
                                                        role="button"
                                                        tabIndex={0}
                                                        aria-label={`${stat.title}: ${stat.value}`}
                                                        onMouseEnter={() =>
                                                            setActiveStat(stat.title)
                                                        }
                                                        onFocus={() =>
                                                            setActiveStat(stat.title)
                                                        }
                                                        onClick={() =>
                                                            setActiveStat(
                                                                activeStat === stat.title
                                                                    ? null
                                                                    : stat.title
                                                            )
                                                        }
                                                        onKeyDown={(event) => {
                                                            if (
                                                                event.key === "Enter" ||
                                                                event.key === " "
                                                            ) {
                                                                event.preventDefault();
                                                                setActiveStat(stat.title);
                                                            }
                                                        }}
                                                    />

                                                    <g className="stat-label">
                                                        <text
                                                            x={stat.x}
                                                            y={stat.y + 5}
                                                            className="stat-title"
                                                            transform={`rotate(${
                                                                stat.title === "Milk Batches" ? -45 :
                                                                    stat.title === "Cheese Batches" ? 45 :
                                                                        stat.title === "Shipments" ? -45 :
                                                                            45
                                                            }, ${stat.x}, ${stat.y + 5})`}
                                                        >
                                                            {stat.title}
                                                        </text>
                                                    </g>
                                                </g>
                                            ))}

                                            <circle
                                                cx="220"
                                                cy="220"
                                                r="105"
                                                className="stats-centre"
                                            />

                                            <text
                                                x="220"
                                                y="213"
                                                className="centre-title"
                                            >
                                                BLOCK
                                            </text>

                                            <text
                                                x="220"
                                                y="238"
                                                className="centre-title"
                                            >
                                                CHEESE
                                            </text>
                                        </svg>
                                    </div>

                                    <div
                                        className={`stat-popup ${
                                            selectedStat ? "visible" : ""
                                        }`}
                                        aria-live="polite"
                                    >
                                        {selectedStat ? (
                                            <>
                                                <span className="popup-eyebrow">
                                                    SUPPLY CHAIN DATA
                                                </span>

                                                <h3>{selectedStat.title}</h3>

                                                <strong className="popup-value">
                                                    {selectedStat.value}
                                                </strong>

                                                <p>
                                                    {selectedStat.description}
                                                </p>

                                                <div className="popup-footer">
                                                    <span className="status-dot"></span>
                                                    Blockchain tracked
                                                </div>
                                            </>
                                        ) : (
                                            <div className="popup-placeholder">
                                                <span className="popup-mark">BC</span>

                                                <h3>Explore the Overview</h3>

                                                <p>
                                                    Hover over a section of the
                                                    circle to explore its
                                                    statistics.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </section>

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
                                            <strong>
                                                {chainId
                                                    ? Number.parseInt(
                                                        chainId,
                                                        chainId.startsWith("0x") ? 16 : 10
                                                    )
                                                    : "Unknown"}
                                            </strong>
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
                                    </div>
                                </div>
                            </section>
                        </>
                    ) : (
                        <section className="content">
                            <div className="content-heading">
                                <span className="eyebrow">
                                    BLOCKCHEESE MANAGEMENT
                                </span>

                                <h1>{activePage} Management</h1>

                                <p>
                                    Welcome to the {activePage.toLowerCase()}
                                    {" "}section of BlockCheese.
                                </p>
                            </div>

                            <div className="panel placeholder-panel">
                                <div className="empty-icon">--</div>

                                <h3>{activePage} Module</h3>

                                <p>
                                    This module will be implemented in the
                                    next development phase.
                                </p>
                            </div>
                        </section>
                    )}
                </div>
            </main>
        </div>
    );
}

export default App;
