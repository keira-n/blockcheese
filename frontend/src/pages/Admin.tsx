import { useEffect, useState } from "react";
import { BrowserProvider, Contract, isAddress } from "ethers";

import {
    ROLE_MANAGER_ADDRESS,
    ROLE_MANAGER_ABI
} from "../contracts/contractConfig";

interface AdminProps {
    account: string | null;
    isSepolia: boolean;
    walletRoles: string[];
}

const ROLES = [
    "Admin",
    "Farmer",
    "Cheesemaker",
    "Distributor",
    "Retailer"
] as const;

type Role = typeof ROLES[number];

const ROLE_FUNCTIONS: Record<Role, string> = {
    Admin: "DEFAULT_ADMIN_ROLE",
    Farmer: "FARMER_ROLE",
    Cheesemaker: "CHEESEMAKER_ROLE",
    Distributor: "DISTRIBUTOR_ROLE",
    Retailer: "RETAILER_ROLE"
};

const REGISTER_FUNCTIONS = {
    Farmer: "registerFarmer",
    Cheesemaker: "registerCheesemaker",
    Distributor: "registerDistributor",
    Retailer: "registerRetailer"
} as const;

type ParticipantRole = keyof typeof REGISTER_FUNCTIONS;

export default function Admin({
                                  account,
                                  isSepolia,
                                  walletRoles
                              }: AdminProps) {
    const [isAdmin, setIsAdmin] = useState(false);
    const [isCheckingAdmin, setIsCheckingAdmin] = useState(true);

    const [participantAddress, setParticipantAddress] = useState("");
    const [participantRole, setParticipantRole] =
        useState<ParticipantRole>("Farmer");

    const [adminAddress, setAdminAddress] = useState("");

    const [lookupAddress, setLookupAddress] = useState("");
    const [selectedRole, setSelectedRole] = useState<Role>("Farmer");
    const [lookupRoles, setLookupRoles] =
        useState<Record<string, boolean> | null>(null);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");

    async function getContract(withSigner = false) {
        if (!window.ethereum) {
            throw new Error("Please install MetaMask.");
        }

        const provider = new BrowserProvider(window.ethereum as any);

        if (withSigner) {
            const signer = await provider.getSigner();

            return new Contract(
                ROLE_MANAGER_ADDRESS,
                ROLE_MANAGER_ABI,
                signer
            );
        }

        return new Contract(
            ROLE_MANAGER_ADDRESS,
            ROLE_MANAGER_ABI,
            provider
        );
    }

    function showMessage(text: string, type: string) {
        setMessage(text);
        setMessageType(type);
    }

    async function checkAdminAccess() {
        if (!account || !isSepolia) {
            setIsAdmin(false);
            setIsCheckingAdmin(false);
            return;
        }

        try {
            setIsCheckingAdmin(true);

            const contract = await getContract();
            const adminRole = await contract.DEFAULT_ADMIN_ROLE();

            const result = await contract.hasRole(adminRole, account);

            setIsAdmin(result);
        } catch {
            setIsAdmin(false);
        } finally {
            setIsCheckingAdmin(false);
        }
    }

    useEffect(() => {
        void checkAdminAccess();
    }, [account, isSepolia]);

    async function performTransaction(
        operation: (contract: Contract) => Promise<any>,
        successMessage: string
    ) {
        try {
            if (!account) {
                throw new Error("Connect your wallet first.");
            }

            if (!isSepolia) {
                throw new Error("Please switch to the Sepolia network.");
            }

            if (!isAdmin) {
                throw new Error("Administrator access is required.");
            }

            setIsSubmitting(true);
            setMessage("");

            const contract = await getContract(true);
            const transaction = await operation(contract);
            const receipt = await transaction.wait();

            if (!receipt) {
                throw new Error("Transaction was not confirmed.");
            }

            showMessage(successMessage, "success");

            await checkAdminAccess();

            return true;
        } catch (error) {
            showMessage(
                error instanceof Error
                    ? error.message
                    : "An unexpected error occurred.",
                "error"
            );

            return false;
        } finally {
            setIsSubmitting(false);
        }
    }

    async function registerParticipant() {
        try {
            if (!isAddress(participantAddress)) {
                throw new Error("Enter a valid wallet address.");
            }

            const success = await performTransaction(
                (contract) =>
                    contract[REGISTER_FUNCTIONS[participantRole]](
                        participantAddress
                    ),
                `${participantRole} registered successfully.`
            );

            if (success) {
                setParticipantAddress("");
            }
        } catch (error) {
            showMessage(
                error instanceof Error ? error.message : "Invalid form data.",
                "error"
            );
        }
    }

    async function grantAdministrator() {
        try {
            if (!isAddress(adminAddress)) {
                throw new Error("Enter a valid wallet address.");
            }

            const success = await performTransaction(
                async (contract) => {
                    const adminRole = await contract.DEFAULT_ADMIN_ROLE();

                    return contract.grantRole(adminRole, adminAddress);
                },
                "Administrator access granted successfully."
            );

            if (success) {
                setAdminAddress("");
            }
        } catch (error) {
            showMessage(
                error instanceof Error ? error.message : "Invalid form data.",
                "error"
            );
        }
    }

    async function lookupWalletRoles() {
        try {
            if (!isAddress(lookupAddress)) {
                throw new Error("Enter a valid wallet address.");
            }

            setIsSubmitting(true);
            setMessage("");

            const contract = await getContract();
            const roles: Record<string, boolean> = {};

            for (const role of ROLES) {
                const roleId = await contract[ROLE_FUNCTIONS[role]]();

                roles[role] = await contract.hasRole(
                    roleId,
                    lookupAddress
                );
            }

            setLookupRoles(roles);
            showMessage("Wallet roles retrieved successfully.", "success");
        } catch (error) {
            setLookupRoles(null);

            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to retrieve wallet roles.",
                "error"
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function revokeSelectedRole() {
        try {
            if (!isAddress(lookupAddress)) {
                throw new Error("Enter a valid wallet address.");
            }

            if (!lookupRoles || !lookupRoles[selectedRole]) {
                throw new Error(
                    `This wallet does not have the ${selectedRole} role.`
                );
            }

            if (
                selectedRole === "Admin" &&
                lookupAddress.toLowerCase() === account?.toLowerCase()
            ) {
                throw new Error(
                    "You cannot revoke your own administrator access."
                );
            }

            const success = await performTransaction(
                async (contract) => {
                    const roleId = await contract[ROLE_FUNCTIONS[selectedRole]]();

                    return contract.revokeRole(roleId, lookupAddress);
                },
                `${selectedRole} role revoked successfully.`
            );

            if (success) {
                await lookupWalletRoles();
            }
        } catch (error) {
            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to revoke role.",
                "error"
            );
        }
    }

    if (!account || !isSepolia || isCheckingAdmin || !isAdmin) {
        const title = !account
            ? "Wallet Not Connected"
            : !isSepolia
                ? "Incorrect Network"
                : isCheckingAdmin
                    ? "Checking Administrator Access"
                    : "Access Restricted";

        const description = !account
            ? "Connect your MetaMask wallet to access administrator functions."
            : !isSepolia
                ? "Switch your wallet to the Sepolia test network."
                : isCheckingAdmin
                    ? "Verifying your administrator permissions."
                    : "Your connected wallet does not have the administrator role.";

        return (
            <section className="content">
                <div className="content-heading">
                    <span className="eyebrow">SYSTEM MANAGEMENT</span>
                    <h1>Administrator</h1>
                    <p>Manage BlockCheese participants and access permissions.</p>
                </div>

                <div className="panel placeholder-panel">
                    <h3>{title}</h3>
                    <p>{description}</p>
                </div>
            </section>
        );
    }

    return (
        <section className="content">
            <div className="content-heading">
                <span className="eyebrow">SYSTEM MANAGEMENT</span>
                <h1>Administrator</h1>
                <p>
                    Register participants and manage wallet permissions across
                    the BlockCheese supply chain.
                </p>
            </div>

            {message && (
                <div className={`form-message ${messageType}`}>
                    {message}
                </div>
            )}

            <div className="admin-grid">
                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">PARTICIPANT MANAGEMENT</span>
                            <h3>Register Participant</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void registerParticipant();
                        }}
                    >
                        <div className="form-group">
                            <label>Wallet Address</label>
                            <input
                                type="text"
                                value={participantAddress}
                                onChange={(event) =>
                                    setParticipantAddress(event.target.value)
                                }
                                placeholder="0x..."
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label>Participant Role</label>
                            <select
                                value={participantRole}
                                onChange={(event) =>
                                    setParticipantRole(
                                        event.target.value as ParticipantRole
                                    )
                                }
                            >
                                {Object.keys(REGISTER_FUNCTIONS).map((role) => (
                                    <option key={role} value={role}>
                                        {role}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            Register Participant
                        </button>
                    </form>
                </div>

                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">ADMINISTRATOR ACCESS</span>
                            <h3>Grant Administrator</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void grantAdministrator();
                        }}
                    >
                        <div className="form-group">
                            <label>Wallet Address</label>
                            <input
                                type="text"
                                value={adminAddress}
                                onChange={(event) =>
                                    setAdminAddress(event.target.value)
                                }
                                placeholder="0x..."
                                required
                            />
                            <small>
                                This wallet will receive full administrator permissions.
                            </small>
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            Grant Administrator Access
                        </button>
                    </form>
                </div>

                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">ACCESS CONTROL</span>
                            <h3>Manage Wallet Roles</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void lookupWalletRoles();
                        }}
                    >
                        <div className="form-group">
                            <label>Wallet Address</label>
                            <input
                                type="text"
                                value={lookupAddress}
                                onChange={(event) => {
                                    setLookupAddress(event.target.value);
                                    setLookupRoles(null);
                                }}
                                placeholder="0x..."
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            Check Wallet Roles
                        </button>
                    </form>

                    {lookupRoles && (
                        <div className="admin-role-list">
                            <h4>Assigned Roles</h4>

                            {Object.entries(lookupRoles).map(([role, assigned]) => (
                                <div className="admin-role-item" key={role}>
                                    <span>{role}</span>
                                    <span className={assigned ? "connected" : "disconnected"}>
                                        {assigned ? "Assigned" : "Not assigned"}
                                    </span>
                                </div>
                            ))}

                            <div className="form-group">
                                <label>Role to Revoke</label>
                                <select
                                    value={selectedRole}
                                    onChange={(event) =>
                                        setSelectedRole(event.target.value as Role)
                                    }
                                >
                                    {ROLES.map((role) => (
                                        <option
                                            key={role}
                                            value={role}
                                            disabled={!lookupRoles[role]}
                                        >
                                            {role}
                                            {!lookupRoles[role] ? " (Not assigned)" : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <button
                                type="button"
                                className="submit-button danger-button"
                                onClick={() => void revokeSelectedRole()}
                                disabled={
                                    isSubmitting ||
                                    !lookupRoles[selectedRole]
                                }
                            >
                                Revoke Selected Role
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
