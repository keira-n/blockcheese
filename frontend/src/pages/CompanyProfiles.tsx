import { useEffect, useState } from "react";
import type { SubmitEvent } from "react";
import { BrowserProvider } from "ethers";
import "../assets/styles/CompanyProfiles.css";

const API_URL = "https://blockcheese-api.blockcheese.workers.dev";

interface CompanyProfileProps {
    account: string | null;
    isSepolia: boolean;
}

interface WalletCompany {
    address: string;
    company_id: number;
    wallet_created_at: string;
    company_name: string;
    company_created_at: string;
}

interface Company {
    id: number;
    name: string;
    created_at: string;
    wallet_count?: number;
}

interface ApiResponse<T> {
    success: boolean;
    message?: string;
    data?: T;
}

interface Challenge {
    nonce: string;
    message: string;
    expiresAt: number;
}

interface WalletLinkResult {
    address: string;
    company_id: number;
    created_at: string;
    company_name: string;
}

function CompanyProfiles({
                            account,
                            isSepolia
                        }: CompanyProfileProps) {
    const [companyName, setCompanyName] = useState("");
    const [companyId, setCompanyId] = useState("");

    const [walletCompany, setWalletCompany] =
        useState<WalletCompany | null>(null);

    const [companyDetails, setCompanyDetails] =
        useState<Company | null>(null);

    const [loading, setLoading] = useState(false);
    const [creating, setCreating] = useState(false);
    const [linking, setLinking] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Load the company currently associated with the connected wallet.
    const loadWalletCompany = async () => {
        if (!account || !isSepolia) {
            setWalletCompany(null);
            setCompanyDetails(null);
            return;
        }

        try {
            setLoading(true);
            setError("");

            const response = await fetch(
                `${API_URL}/api/wallets/${encodeURIComponent(account)}`
            );

            const result =
                await response.json() as ApiResponse<WalletCompany>;

            if (!response.ok || !result.success || !result.data) {
                if (response.status === 404) {
                    setWalletCompany(null);
                    setCompanyDetails(null);
                    return;
                }

                throw new Error(
                    result.message ||
                    "Unable to retrieve wallet information."
                );
            }

            setWalletCompany(result.data);
            setCompanyId(String(result.data.company_id));

            const companyResponse = await fetch(
                `${API_URL}/api/companies/${result.data.company_id}`
            );

            const companyResult =
                await companyResponse.json() as ApiResponse<Company>;

            if (
                companyResponse.ok &&
                companyResult.success &&
                companyResult.data
            ) {
                setCompanyDetails(companyResult.data);
            } else {
                setCompanyDetails(null);
            }
        } catch (err) {
            console.error("Company lookup failed:", err);

            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to retrieve company information."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            if (!account || !isSepolia) {
                setWalletCompany(null);
                setCompanyDetails(null);
                setCompanyId("");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `${API_URL}/api/wallets/${encodeURIComponent(account)}`
                );

                const result =
                    await response.json() as ApiResponse<WalletCompany>;

                if (cancelled) return;

                if (!response.ok || !result.success || !result.data) {
                    if (response.status === 404) {
                        setWalletCompany(null);
                        setCompanyDetails(null);
                        return;
                    }

                    throw new Error(
                        result.message ||
                        "Unable to retrieve wallet information."
                    );
                }

                setWalletCompany(result.data);
                setCompanyId(String(result.data.company_id));

                const companyResponse = await fetch(
                    `${API_URL}/api/companies/${result.data.company_id}`
                );

                const companyResult =
                    await companyResponse.json() as ApiResponse<Company>;

                if (cancelled) return;

                if (
                    companyResponse.ok &&
                    companyResult.success &&
                    companyResult.data
                ) {
                    setCompanyDetails(companyResult.data);
                } else {
                    setCompanyDetails(null);
                }
            } catch (err) {
                if (cancelled) return;

                console.error("Company lookup failed:", err);

                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to retrieve company information."
                );
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [account, isSepolia]);

    // Request a challenge, sign it with MetaMask and link the wallet.
    const linkWallet = async (targetCompanyId: number) => {
        if (!account) {
            throw new Error("Connect your wallet first.");
        }

        if (!isSepolia) {
            throw new Error("Please connect to the Sepolia testnet.");
        }

        if (!window.ethereum) {
            throw new Error("MetaMask was not detected.");
        }

        setLinking(true);
        setError("");
        setSuccess("");

        try {
            const provider = new BrowserProvider(
                window.ethereum as any
            );

            const signer = await provider.getSigner();
            const signerAddress = await signer.getAddress();

            if (signerAddress.toLowerCase() !== account.toLowerCase()) {
                throw new Error(
                    "The connected MetaMask account has changed. Please reconnect your wallet."
                );
            }

            // Request a one-time wallet-link challenge.
            const challengeResponse = await fetch(
                `${API_URL}/api/wallet-link-challenges`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        address: account,
                        companyId: targetCompanyId
                    })
                }
            );

            const challengeResult =
                await challengeResponse.json() as ApiResponse<Challenge>;

            if (
                !challengeResponse.ok ||
                !challengeResult.success ||
                !challengeResult.data
            ) {
                throw new Error(
                    challengeResult.message ||
                    "Unable to create wallet-link challenge."
                );
            }

            const challenge = challengeResult.data;

            // Sign the exact message supplied by the backend.
            const signature = await signer.signMessage(
                challenge.message
            );

            // Submit the signature for backend verification.
            const linkResponse = await fetch(
                `${API_URL}/api/wallets`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        address: account,
                        companyId: targetCompanyId,
                        nonce: challenge.nonce,
                        signature
                    })
                }
            );

            const linkResult =
                await linkResponse.json() as ApiResponse<WalletLinkResult>;

            if (
                !linkResponse.ok ||
                !linkResult.success ||
                !linkResult.data
            ) {
                throw new Error(
                    linkResult.message ||
                    "Unable to link wallet."
                );
            }

            setSuccess("Wallet successfully linked to the company.");

            await loadWalletCompany();
        } catch (err) {
            if (
                err instanceof Error &&
                (err as Error & { code?: number }).code === 4001
            ) {
                setError("Signature request was rejected in MetaMask.");
            } else {
                setError(
                    err instanceof Error
                        ? err.message
                        : "An unexpected error occurred while linking the wallet."
                );
            }

            throw err;
        } finally {
            setLinking(false);
        }
    };

    // Create a company, then link the connected wallet to it.
    const handleCreateCompany = async (
        event: SubmitEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        if (!account) {
            setError("Connect your wallet first.");
            return;
        }

        if (!isSepolia) {
            setError("Please connect to the Sepolia testnet.");
            return;
        }

        const trimmedName = companyName.trim();

        if (!trimmedName) {
            setError("Enter a company name.");
            return;
        }

        try {
            setCreating(true);
            setError("");
            setSuccess("");

            const response = await fetch(
                `${API_URL}/api/companies`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        name: trimmedName
                    })
                }
            );

            const result =
                await response.json() as ApiResponse<Company>;

            if (
                !response.ok ||
                !result.success ||
                !result.data
            ) {
                throw new Error(
                    result.message || "Unable to create company."
                );
            }

            const createdCompany = result.data;

            setCompanyId(String(createdCompany.id));
            setCompanyName("");

            await linkWallet(createdCompany.id);
        } catch (err) {
            if (!(err instanceof Error && err.message.includes("rejected"))) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to create company."
                );
            }
        } finally {
            setCreating(false);
        }
    };

    // Link the connected wallet to an existing company.
    const handleLinkExistingCompany = async (
        event: SubmitEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        const parsedCompanyId = Number(companyId);

        if (
            !Number.isInteger(parsedCompanyId) ||
            parsedCompanyId <= 0
        ) {
            setError("Enter a valid company ID.");
            return;
        }

        try {
            await linkWallet(parsedCompanyId);
        } catch {
            // The linkWallet function already displays the error.
        }
    };

    const isBusy = loading || creating || linking;
    const canUsePage = Boolean(account && isSepolia);

    const buttonClass = isBusy || !canUsePage
        ? "company-button disabled"
        : "company-button";

    return (
        <div className="company-profile">
            <div className="company-page-header">
                <h1>Company Profile</h1>

                <p>
                    Register your company and associate Ethereum wallets
                    with its supply-chain activities.
                </p>
            </div>

            {!account && (
                <div className="company-panel">
                    <h3>Wallet Not Connected</h3>

                    <p>
                        Connect MetaMask to manage your company profile.
                    </p>
                </div>
            )}

            {account && !isSepolia && (
                <div className="company-panel">
                    <h3>Wrong Network</h3>

                    <p>
                        Switch MetaMask to the Ethereum Sepolia testnet
                        to manage company and wallet associations.
                    </p>
                </div>
            )}

            {account && (
                <div className="company-panel">
                    <h3>Connected Wallet</h3>

                    <p className="company-wallet-address">
                        {account}
                    </p>
                </div>
            )}

            {error && (
                <div className="company-message error" role="alert">
                    {error}
                </div>
            )}

            {success && (
                <div className="company-message success" role="status">
                    {success}
                </div>
            )}

            {loading && (
                <div className="company-panel">
                    <p className="company-muted">
                        Loading company information...
                    </p>
                </div>
            )}

            {!loading && walletCompany && (
                <div className="company-panel">
                    <h3>Linked Company</h3>

                    <h2 className="company-name">
                        {walletCompany.company_name}
                    </h2>

                    <div className="company-details">
                        <div className="company-detail">
                            <span>Company ID</span>
                            <p>{walletCompany.company_id}</p>
                        </div>

                        <div className="company-detail">
                            <span>Wallet Address</span>
                            <p className="company-wallet-address">
                                {walletCompany.address}
                            </p>
                        </div>

                        <div className="company-detail">
                            <span>Company Wallets</span>
                            <p>
                                {companyDetails?.wallet_count ?? "—"}
                            </p>
                        </div>

                        <div className="company-detail">
                            <span>Company Created</span>
                            <p>
                                {new Date(
                                    walletCompany.company_created_at
                                ).toLocaleDateString("en-GB")}
                            </p>
                        </div>
                    </div>

                    <p className="company-note">
                        This wallet is already associated with this company.
                        A wallet can only belong to one company.
                    </p>
                </div>
            )}

            {canUsePage && !loading && !walletCompany && (
                <>
                    <div className="company-panel">
                        <h3>Create a Company</h3>

                        <p>
                            Register a new company. Your connected wallet
                            will be linked to it after you sign the
                            wallet-link authorisation.
                        </p>

                        <form onSubmit={handleCreateCompany}>
                            <label htmlFor="company-name">
                                Company Name
                            </label>

                            <input
                                id="company-name"
                                type="text"
                                value={companyName}
                                onChange={(event) =>
                                    setCompanyName(event.target.value)
                                }
                                placeholder="Enter your company name"
                                maxLength={150}
                                required
                            />

                            <button
                                type="submit"
                                disabled={isBusy}
                                className={buttonClass}
                            >
                                {creating
                                    ? "Creating Company..."
                                    : linking
                                        ? "Linking Wallet..."
                                        : "Create Company"}
                            </button>
                        </form>
                    </div>

                    <div className="company-panel">
                        <h3>Join an Existing Company</h3>

                        <p>
                            If your company has already been registered,
                            enter its company ID to associate this wallet
                            with it.
                        </p>

                        <form onSubmit={handleLinkExistingCompany}>
                            <label htmlFor="company-id">
                                Company ID
                            </label>

                            <input
                                id="company-id"
                                type="number"
                                min="1"
                                step="1"
                                value={companyId}
                                onChange={(event) =>
                                    setCompanyId(event.target.value)
                                }
                                placeholder="Enter company ID"
                                required
                            />

                            <button
                                type="submit"
                                disabled={isBusy}
                                className={buttonClass}
                            >
                                {linking
                                    ? "Verifying and Linking..."
                                    : "Link Wallet to Company"}
                            </button>
                        </form>
                    </div>
                </>
            )}

            <p className="company-footer-note">
                Wallet linking requires a MetaMask signature. Signing the
                authorisation message does not send a blockchain transaction
                or cost gas.
            </p>
        </div>
    );
}

export default CompanyProfiles;