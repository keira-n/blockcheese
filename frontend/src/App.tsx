import { useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { BrowserProvider, Contract } from "ethers";
import "./index.css";

import {
    SEPOLIA_CHAIN_ID,
    ROLE_MANAGER_ADDRESS,
    ROLE_MANAGER_ABI
} from "./contracts/contractConfig";

import { connectWallet as connectMetaMask } from "./wallet";

import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import Admin from "./pages/Admin";
import Dashboard from "./pages/Dashboard";
import PlaceholderPage from "./pages/PlaceholderPage";
import Farmer from "./pages/Farmer";
import Cheesemaker from "./pages/Cheesemaker";
import Distributor from "./pages/Distributor";
import Retailer from "./pages/Retailer";
import Traceability from "./pages/Traceability";
import CompanyProfiles from "./pages/CompanyProfiles";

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

declare global {
    interface Window {
        ethereum?: EthereumProvider;
    }
}

const SEPOLIA_CHAIN_HEX = "0xaa36a7";

// Identify the page from the current URL.
function getPageFromUrl() {
    const path = window.location.pathname;

    if (path.startsWith("/traceability")) {
        return "Traceability";
    }

    if (path.startsWith("/company-profile")) {
        return "Company Profile";
    }

    return "Dashboard";
}

function App() {
    const [activePage, setActivePage] = useState(getPageFromUrl);
    const [activeStat, setActiveStat] = useState<string | null>(null);

    const [account, setAccount] = useState<string | null>(null);
    const [chainId, setChainId] = useState<string | null>(null);
    const [isConnecting, setIsConnecting] = useState(false);
    const [walletError, setWalletError] = useState("");

    const [walletRoles, setWalletRoles] = useState<string[]>([]);
    const [roleLoading, setRoleLoading] = useState(false);
    const [roleError, setRoleError] = useState("");

    const ethereum = window.ethereum;

    const isSepolia =
        chainId !== null &&
        Number.parseInt(
            chainId,
            chainId.startsWith("0x") ? 16 : 10
        ) === Number(SEPOLIA_CHAIN_ID);

    // Handle navigation from the sidebar.
    const handlePageChange: Dispatch<SetStateAction<string>> = (page) => {
        const nextPage =
            typeof page === "function"
                ? page(activePage)
                : page;

        setActivePage(nextPage);

        let nextPath = "/";

        if (nextPage === "Traceability") {
            nextPath = "/traceability";
        } else if (nextPage === "Company Profile") {
            nextPath = "/company-profile";
        }

        if (window.location.pathname !== nextPath) {
            window.history.pushState({}, "", nextPath);
        }
    };

    // Support browser back and forward navigation.
    useEffect(() => {
        const handlePopState = () => {
            setActivePage(getPageFromUrl());
        };

        window.addEventListener("popstate", handlePopState);

        return () => {
            window.removeEventListener("popstate", handlePopState);
        };
    }, []);

    // Detect existing wallet connection and listen for changes.
    useEffect(() => {
        if (!ethereum) return;

        let mounted = true;

        const handleAccountsChanged = (...args: unknown[]) => {
            if (!mounted) return;

            const accounts = args[0] as string[];

            setAccount(
                accounts.length > 0 ? accounts[0] : null
            );

            setWalletRoles([]);
            setRoleError("");
            setWalletError("");
        };

        const handleChainChanged = (...args: unknown[]) => {
            if (!mounted) return;

            setChainId(args[0] as string);
            setWalletRoles([]);
            setRoleError("");
            setWalletError("");
        };

        ethereum.request({
            method: "eth_accounts"
        })
            .then((result) => {
                if (!mounted) return;

                const accounts = result as string[];

                setAccount(
                    accounts.length > 0 ? accounts[0] : null
                );
            })
            .catch(() => {});

        ethereum.request({
            method: "eth_chainId"
        })
            .then((result) => {
                if (mounted) {
                    setChainId(result as string);
                }
            })
            .catch(() => {});

        ethereum.on?.(
            "accountsChanged",
            handleAccountsChanged
        );

        ethereum.on?.(
            "chainChanged",
            handleChainChanged
        );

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

    // Connect to MetaMask or request access to another account.
    const handleConnectWallet = async () => {
        if (!ethereum) {
            setWalletError(
                "MetaMask was not detected. Please install MetaMask."
            );
            return;
        }

        try {
            setIsConnecting(true);
            setWalletError("");

            const wallet = await connectMetaMask();

            setAccount(wallet.address);

            const currentChain = await ethereum.request({
                method: "eth_chainId"
            }) as string;

            setChainId(currentChain);
        } catch (error) {
            const walletError = error as { code?: number };

            if (walletError.code === 4001) {
                setWalletError(
                    "Wallet connection was rejected."
                );
            } else {
                setWalletError(
                    "Unable to connect to MetaMask."
                );
            }
        } finally {
            setIsConnecting(false);
        }
    };

    // Explicitly allow users to choose another MetaMask account.
    const handleChangeWallet = async () => {
        if (!ethereum) {
            setWalletError(
                "MetaMask was not detected. Please install MetaMask."
            );
            return;
        }

        try {
            setIsConnecting(true);
            setWalletError("");

            await ethereum.request({
                method: "wallet_requestPermissions",
                params: [
                    { eth_accounts: {} }
                ]
            });

            const accounts = await ethereum.request({
                method: "eth_requestAccounts"
            }) as string[];

            if (!accounts || accounts.length === 0) {
                setAccount(null);
                setWalletRoles([]);
                return;
            }

            setAccount(accounts[0]);
            setWalletRoles([]);
            setRoleError("");

            const currentChain = await ethereum.request({
                method: "eth_chainId"
            }) as string;

            setChainId(currentChain);
        } catch (error) {
            const walletError = error as { code?: number };

            if (walletError.code === 4001) {
                setWalletError(
                    "Wallet change was cancelled."
                );
            } else {
                setWalletError(
                    "Unable to change wallet. Please try again in MetaMask."
                );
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
                setWalletError(
                    "Network switch was rejected."
                );
            } else {
                setWalletError(
                    "Unable to switch networks. Please select Sepolia in MetaMask."
                );
            }
        }
    };

    // Decide which wallet action to perform.
    const handleWalletClick = () => {
        if (!account) {
            handleConnectWallet();
        } else if (!isSepolia) {
            switchToSepolia();
        } else {
            handleChangeWallet();
        }
    };

    // Retrieve the connected wallet's registered roles.
    useEffect(() => {
        let cancelled = false;

        const loadRoles = async () => {
            if (!account || !isSepolia || !ethereum) {
                setWalletRoles([]);
                setRoleError("");
                setRoleLoading(false);
                return;
            }

            try {
                setRoleLoading(true);
                setRoleError("");

                const provider = new BrowserProvider(
                    ethereum as any
                );

                const roleManager = new Contract(
                    ROLE_MANAGER_ADDRESS,
                    ROLE_MANAGER_ABI,
                    provider
                );

                const adminRole =
                    await roleManager.DEFAULT_ADMIN_ROLE();

                const [
                    isAdmin,
                    isFarmer,
                    isCheesemaker,
                    isDistributor,
                    isRetailer
                ] = await Promise.all([
                    roleManager.hasRole(adminRole, account),
                    roleManager.isFarmer(account),
                    roleManager.isCheesemaker(account),
                    roleManager.isDistributor(account),
                    roleManager.isRetailer(account)
                ]);

                const detectedRoles: string[] = [];

                if (isAdmin) detectedRoles.push("Admin");
                if (isFarmer) detectedRoles.push("Farmer");
                if (isCheesemaker) detectedRoles.push("Cheesemaker");
                if (isDistributor) detectedRoles.push("Distributor");
                if (isRetailer) detectedRoles.push("Retailer");

                if (!cancelled) {
                    setWalletRoles(detectedRoles);
                }
            } catch (error) {
                console.error(
                    "Role detection failed:",
                    error
                );

                if (!cancelled) {
                    setWalletRoles([]);
                    setRoleError(
                        "Unable to retrieve roles from RoleManager."
                    );
                }
            } finally {
                if (!cancelled) {
                    setRoleLoading(false);
                }
            }
        };

        loadRoles();

        return () => {
            cancelled = true;
        };
    }, [account, isSepolia]);

    const roleDisplay = walletRoles.length > 0
        ? walletRoles.join(", ")
        : "No registered role";

    return (
        <div className="app">
            <Sidebar
                activePage={activePage}
                setActivePage={handlePageChange}
                isSepolia={isSepolia}
                isAdmin={walletRoles.includes("Admin")}
            />

            <main className="main">
                <Topbar
                    activePage={activePage}
                    account={account}
                    isSepolia={isSepolia}
                    isConnecting={isConnecting}
                    onWalletClick={handleWalletClick}
                />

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
                        <Dashboard
                            activeStat={activeStat}
                            setActiveStat={setActiveStat}
                            isSepolia={isSepolia}
                            chainId={chainId}
                            account={account}
                            roleLoading={roleLoading}
                            roleDisplay={roleDisplay}
                            roleError={roleError}
                        />
                    ) : activePage === "Admin" ? (
                        <Admin
                            account={account}
                            isSepolia={isSepolia}
                            walletRoles={walletRoles}
                        />
                    ) : activePage === "Farmer" ? (
                        <Farmer
                            account={account}
                            isSepolia={isSepolia}
                            walletRoles={walletRoles}
                        />
                    ) : activePage === "Cheesemaker" ? (
                        <Cheesemaker
                            account={account}
                            isSepolia={isSepolia}
                            walletRoles={walletRoles}
                        />
                    ) : activePage === "Distributor" ? (
                        <Distributor
                            account={account}
                            isSepolia={isSepolia}
                            walletRoles={walletRoles}
                        />
                    ) : activePage === "Retailer" ? (
                        <Retailer
                            account={account}
                            isSepolia={isSepolia}
                            walletRoles={walletRoles}
                        />
                    ) : activePage === "Traceability" ? (
                        <Traceability
                            account={account}
                            isSepolia={isSepolia}
                            walletRoles={walletRoles}
                        />
                    ) : activePage === "Company Profile" ? (
                        <CompanyProfiles
                            account={account}
                            isSepolia={isSepolia}
                        />
                    ) : (
                        <PlaceholderPage activePage={activePage} />
                    )}
                </div>
            </main>
        </div>
    );
}

export default App;
