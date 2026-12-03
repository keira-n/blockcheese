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

interface GeneratedIdResponse {
    success: boolean;
    id: string;
    message?: string;
}

interface ApiResponse {
    success: boolean;
    message?: string;
}

const API_BASE_URL = "https://blockcheese-api.blockcheese.workers.dev";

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
    const [copiedId, setCopiedId] = useState(false);

    const hasRole = walletRoles.includes("Distributor");

    function showMessage(text: string, type: string) {
        setMessage(text);
        setMessageType(type);
    }

    async function copyShipmentId() {
        if (!shipmentId) return;

        try {
            await navigator.clipboard.writeText(shipmentId);
            setCopiedId(true);
            window.setTimeout(() => setCopiedId(false), 2000);
        } catch {
            showMessage(
                "Unable to copy the shipment ID. Please copy it manually.",
                "error"
            );
        }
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
    ): Promise<string | false> {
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

            if (!receipt || receipt.status !== 1) {
                throw new Error(
                    "Transaction failed or was not confirmed."
                );
            }

            showMessage(successMessage, "success");
            return transaction.hash;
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

    async function registerShipment(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        try {
            validateBytes32(cheeseId, "Cheese batch ID");

            if (!isAddress(retailerAddress)) {
                throw new Error(
                    "Enter a valid retailer wallet address."
                );
            }

            if (!destination.trim()) {
                throw new Error("Enter a shipment destination.");
            }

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
            setCopiedId(false);

            const idResponse = await fetch(
                `${API_BASE_URL}/api/ids/shipment`,
                { method: "POST" }
            );

            const idResult =
                await idResponse.json() as GeneratedIdResponse;

            if (
                !idResponse.ok ||
                !idResult.success ||
                !idResult.id
            ) {
                throw new Error(
                    idResult.message ||
                    "Failed to generate shipment ID."
                );
            }

            const generatedShipmentId = idResult.id;

            validateBytes32(
                generatedShipmentId,
                "Generated shipment ID"
            );

            setShipmentId(generatedShipmentId);

            const contract = await getContract(true);
            const transaction = await contract.registerShipment(
                generatedShipmentId,
                cheeseId,
                retailerAddress,
                destination.trim()
            );

            showMessage(
                "Transaction submitted. Waiting for blockchain confirmation...",
                "success"
            );

            const receipt = await transaction.wait();

            if (!receipt || receipt.status !== 1) {
                throw new Error(
                    "The blockchain transaction failed."
                );
            }

            const transactionHash = transaction.hash;

            showMessage(
                "Blockchain confirmed. Saving shipment to the database...",
                "success"
            );

            const saveResponse = await fetch(
                `${API_BASE_URL}/api/shipments`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        id: generatedShipmentId,
                        cheeseId,
                        distributorAddress: account,
                        retailerAddress,
                        destination: destination.trim(),
                        transactionHash
                    })
                }
            );

            const saveResult =
                await saveResponse.json() as ApiResponse;

            if (!saveResponse.ok || !saveResult.success) {
                throw new Error(
                    `Blockchain registration succeeded, but saving the shipment to the database failed.
                    \n\nShipment ID: ${generatedShipmentId}\nTransaction: ${transactionHash}\n\n
                    ${saveResult.message || ""}`
                );
            }

            showMessage(
                `Shipment registered and saved successfully.\nShipment ID: ${generatedShipmentId}`,
                "success"
            );

            setCheeseId("");
            setRetailerAddress("");
            setDestination("");
        } catch (error) {
            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to register shipment.",
                "error"
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function transferOwnership(
        event: SubmitEvent<HTMLFormElement>
    ) {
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
                error instanceof Error
                    ? error.message
                    : "Invalid form data.",
                "error"
            );
        }
    }

    async function lookupShipment(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        try {
            validateBytes32(lookupId, "Shipment ID");

            setIsSubmitting(true);
            setMessage("");

            const contract = await getContract(false);
            const result = await contract.getShipment(lookupId);

            setShipmentRecord(result);
            showMessage(
                "Shipment record retrieved successfully.",
                "success"
            );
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
                <div
                    className={`form-message ${messageType}`}
                    style={{ whiteSpace: "pre-line" }}
                    role="alert"
                >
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

                            <div className="generated-id-field">
                                <input
                                    type="text"
                                    value={shipmentId}
                                    readOnly
                                    placeholder="Generated automatically"
                                />

                                <button
                                    type="button"
                                    className="copy-button"
                                    onClick={copyShipmentId}
                                    disabled={!shipmentId}
                                >
                                    {copiedId ? "Copied" : "Copy"}
                                </button>
                            </div>

                            <small>
                                Automatically generated when you register a
                                shipment. This field cannot be edited.
                            </small>
                        </div>

                        <div className="form-group">
                            <label>Cheese Batch ID</label>
                            <input
                                type="text"
                                value={cheeseId}
                                onChange={(event) =>
                                    setCheeseId(event.target.value)
                                }
                                placeholder="Enter cheese batch ID"
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label>Retailer Wallet Address</label>
                            <input
                                type="text"
                                value={retailerAddress}
                                onChange={(event) =>
                                    setRetailerAddress(event.target.value)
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
                                onChange={(event) =>
                                    setDestination(event.target.value)
                                }
                                placeholder="Enter delivery destination"
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            {isSubmitting
                                ? "Processing..."
                                : "Register Shipment"}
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
                                onChange={(event) =>
                                    setTransferShipmentId(event.target.value)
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
                                onChange={(event) =>
                                    setLookupId(event.target.value)
                                }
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