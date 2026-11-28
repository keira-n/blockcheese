import { useState } from "react";
import type { SubmitEvent } from "react";
import {
    BrowserProvider,
    Contract,
    isAddress,
    isHexString
} from "ethers";

import {
    DISTRIBUTION_ADDRESS,
    DISTRIBUTION_ABI
} from "../contracts/contractConfig";

interface DistributorProps {
    account: string | null;
    isSepolia: boolean;
    walletRoles: string[];
}

export default function Distributor({
                                        account,
                                        isSepolia,
                                        walletRoles
                                    }: DistributorProps) {
    const [shipmentId, setShipmentId] = useState("");
    const [cheeseId, setCheeseId] = useState("");
    const [retailerAddress, setRetailerAddress] = useState("");
    const [destination, setDestination] = useState("");

    const [transferShipmentId, setTransferShipmentId] = useState("");

    const [lookupId, setLookupId] = useState("");
    const [shipmentRecord, setShipmentRecord] = useState<unknown>(null);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");

    const hasRole = walletRoles.includes("Distributor");

    function showMessage(text: string, type: string) {
        setMessage(text);
        setMessageType(type);
    }

    function validateBytes32(value: string, fieldName: string) {
        if (!isHexString(value, 32)) {
            throw new Error(
                `${fieldName} must be a valid 32-byte hexadecimal ID.`
            );
        }
    }

    async function getContract(withSigner = false) {
        if (!window.ethereum) {
            throw new Error("Please install MetaMask.");
        }

        const provider = new BrowserProvider(window.ethereum);

        if (withSigner) {
            const signer = await provider.getSigner();

            return new Contract(
                DISTRIBUTION_ADDRESS,
                DISTRIBUTION_ABI,
                signer
            );
        }

        return new Contract(
            DISTRIBUTION_ADDRESS,
            DISTRIBUTION_ABI,
            provider
        );
    }

    async function handleTransaction(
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

            if (!hasRole) {
                throw new Error(
                    "Your wallet does not have the Distributor role."
                );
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

    async function registerShipment(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            validateBytes32(shipmentId, "Shipment ID");
            validateBytes32(cheeseId, "Cheese batch ID");

            if (!isAddress(retailerAddress)) {
                throw new Error("Enter a valid retailer wallet address.");
            }

            if (!destination.trim()) {
                throw new Error("Enter a shipment destination.");
            }

            const success = await handleTransaction(
                (contract) =>
                    contract.registerShipment(
                        shipmentId,
                        cheeseId,
                        retailerAddress,
                        destination.trim()
                    ),
                "Shipment registered successfully."
            );

            if (success) {
                setShipmentId("");
                setCheeseId("");
                setRetailerAddress("");
                setDestination("");
            }
        } catch (error) {
            showMessage(
                error instanceof Error ? error.message : "Invalid form data.",
                "error"
            );
        }
    }

    async function transferOwnership(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            validateBytes32(transferShipmentId, "Shipment ID");

            const success = await handleTransaction(
                (contract) =>
                    contract.transferOwnership(transferShipmentId),
                "Shipment ownership transferred successfully."
            );

            if (success) {
                setTransferShipmentId("");
            }
        } catch (error) {
            showMessage(
                error instanceof Error ? error.message : "Invalid form data.",
                "error"
            );
        }
    }

    async function lookupShipment(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            validateBytes32(lookupId, "Shipment ID");

            setIsSubmitting(true);
            setMessage("");

            const contract = await getContract(false);
            const result = await contract.getShipment(lookupId);

            setShipmentRecord(result);
            showMessage("Shipment record retrieved successfully.", "success");
        } catch (error) {
            setShipmentRecord(null);

            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to retrieve shipment record.",
                "error"
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    if (!account || !isSepolia || !hasRole) {
        const title = !account
            ? "Wallet Not Connected"
            : !isSepolia
                ? "Incorrect Network"
                : "Access Restricted";

        const description = !account
            ? "Connect your MetaMask wallet to access distributor functions."
            : !isSepolia
                ? "Switch your wallet to the Sepolia test network."
                : "Your connected wallet does not have the Distributor role.";

        return (
            <section className="content">
                <div className="content-heading">
                    <span className="eyebrow">DISTRIBUTION MANAGEMENT</span>
                    <h1>Distributor</h1>
                    <p>Manage cheese shipments and delivery records.</p>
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
                <span className="eyebrow">SUPPLY CHAIN MANAGEMENT</span>
                <h1>Distributor</h1>
                <p>
                    Register shipments, transfer shipment ownership and
                    retrieve distribution records.
                </p>
            </div>

            {message && (
                <div className={`form-message ${messageType}`}>
                    {message}
                </div>
            )}

            <div className="distributor-grid">
                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">NEW SHIPMENT</span>
                            <h3>Register Shipment</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={registerShipment}
                    >
                        <div className="form-group">
                            <label>Shipment ID</label>
                            <input
                                type="text"
                                value={shipmentId}
                                onChange={(e) => setShipmentId(e.target.value)}
                                placeholder="0x..."
                                required
                            />
                            <small>Enter a 32-byte hexadecimal ID.</small>
                        </div>

                        <div className="form-group">
                            <label>Cheese Batch ID</label>
                            <input
                                type="text"
                                value={cheeseId}
                                onChange={(e) => setCheeseId(e.target.value)}
                                placeholder="0x..."
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label>Retailer Wallet Address</label>
                            <input
                                type="text"
                                value={retailerAddress}
                                onChange={(e) =>
                                    setRetailerAddress(e.target.value)
                                }
                                placeholder="0x..."
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label>Destination</label>
                            <input
                                type="text"
                                value={destination}
                                onChange={(e) => setDestination(e.target.value)}
                                placeholder="Enter delivery destination"
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            Register Shipment
                        </button>
                    </form>
                </div>

                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">SHIPMENT HANDOVER</span>
                            <h3>Transfer Ownership</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={transferOwnership}
                    >
                        <div className="form-group">
                            <label>Shipment ID</label>
                            <input
                                type="text"
                                value={transferShipmentId}
                                onChange={(e) =>
                                    setTransferShipmentId(e.target.value)
                                }
                                placeholder="0x..."
                                required
                            />
                            <small>
                                Enter the shipment ID to transfer.
                            </small>
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            Transfer Ownership
                        </button>
                    </form>
                </div>

                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">SHIPMENT RECORDS</span>
                            <h3>Look Up Shipment</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={lookupShipment}
                    >
                        <div className="form-group">
                            <label>Shipment ID</label>
                            <input
                                type="text"
                                value={lookupId}
                                onChange={(e) => setLookupId(e.target.value)}
                                placeholder="0x..."
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            Look Up Shipment
                        </button>
                    </form>

                    {shipmentRecord !== null && (
                        <div className="shipment-record">
                            <h4>Shipment Record</h4>
                            <pre>
                                {JSON.stringify(
                                    shipmentRecord,
                                    (_, value) =>
                                        typeof value === "bigint"
                                            ? value.toString()
                                            : value,
                                    2
                                )}
                            </pre>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
