import { useState } from "react";
import type { SubmitEvent } from "react";
import {
    BrowserProvider,
    Contract,
    isHexString
} from "ethers";

import {
    RETAIL_ADDRESS,
    RETAIL_ABI
} from "../contracts/contractConfig";

interface RetailerProps {
    account: string | null;
    isSepolia: boolean;
    walletRoles: string[];
}

export default function Retailer({
                                     account,
                                     isSepolia,
                                     walletRoles
                                 }: RetailerProps) {
    const [shipmentId, setShipmentId] = useState("");
    const [quantity, setQuantity] = useState("");

    const [availabilityShipmentId, setAvailabilityShipmentId] = useState("");
    const [isAvailable, setIsAvailable] = useState(true);

    const [lookupId, setLookupId] = useState("");
    const [retailRecord, setRetailRecord] = useState<any>(null);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");

    const hasRole = walletRoles.includes("Retailer");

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
                RETAIL_ADDRESS,
                RETAIL_ABI,
                signer
            );
        }

        return new Contract(
            RETAIL_ADDRESS,
            RETAIL_ABI,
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
                    "Your wallet does not have the Retailer role."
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

    async function confirmReceipt(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            validateBytes32(shipmentId, "Shipment ID");

            const receivedQuantity = Number(quantity);

            if (
                !Number.isSafeInteger(receivedQuantity) ||
                receivedQuantity <= 0
            ) {
                throw new Error(
                    "Quantity must be a positive whole number."
                );
            }

            const success = await handleTransaction(
                (contract) =>
                    contract.confirmReceipt(
                        shipmentId,
                        receivedQuantity
                    ),
                "Shipment receipt confirmed successfully."
            );

            if (success) {
                setShipmentId("");
                setQuantity("");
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

    async function updateAvailability(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        try {
            validateBytes32(
                availabilityShipmentId,
                "Shipment ID"
            );

            const success = await handleTransaction(
                (contract) =>
                    contract.updateAvailability(
                        availabilityShipmentId,
                        isAvailable
                    ),
                "Product availability updated successfully."
            );

            if (success) {
                setAvailabilityShipmentId("");
                setIsAvailable(true);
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

    async function lookupRecord(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            validateBytes32(lookupId, "Shipment ID");

            if (!account || !isSepolia || !hasRole) {
                throw new Error(
                    "Connect an authorised Retailer wallet on Sepolia."
                );
            }

            setIsSubmitting(true);
            setMessage("");
            setRetailRecord(null);

            const contract = await getContract(false);
            const result = await contract.getRetailRecord(lookupId);

            setRetailRecord({
                shipmentId: result.shipmentId,
                cheeseId: result.cheeseId,
                retailer: result.retailer,
                quantityReceived: result.quantityReceived.toString(),
                available: result.available,
                received: result.received
            });

            showMessage(
                "Retail record retrieved successfully.",
                "success"
            );
        } catch (error) {
            setRetailRecord(null);

            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to retrieve retail record.",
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
            ? "Connect your MetaMask wallet to access retailer functions."
            : !isSepolia
                ? "Switch your wallet to the Sepolia test network."
                : "Your connected wallet does not have the Retailer role.";

        return (
            <section className="content">
                <div className="content-heading">
                    <span className="eyebrow">RETAIL MANAGEMENT</span>
                    <h1>Retailer</h1>
                    <p>Manage received products and retail availability.</p>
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
                <span className="eyebrow">RETAIL MANAGEMENT</span>
                <h1>Retailer</h1>
                <p>
                    Confirm incoming cheese shipments, manage product
                    availability and inspect retail records.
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
                            <span className="eyebrow">INCOMING SHIPMENT</span>
                            <h3>Confirm Receipt</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={confirmReceipt}
                    >
                        <div className="form-group">
                            <label>Shipment ID</label>
                            <input
                                type="text"
                                value={shipmentId}
                                onChange={(e) =>
                                    setShipmentId(e.target.value)
                                }
                                placeholder="0x..."
                                required
                            />
                            <small>
                                Enter the 32-byte shipment ID.
                            </small>
                        </div>

                        <div className="form-group">
                            <label>Quantity Received</label>
                            <input
                                type="number"
                                min="1"
                                step="1"
                                value={quantity}
                                onChange={(e) =>
                                    setQuantity(e.target.value)
                                }
                                placeholder="Enter quantity"
                                required
                            />
                            <small>
                                Enter the quantity received as a whole number.
                            </small>
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            Confirm Receipt
                        </button>
                    </form>
                </div>

                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">PRODUCT MANAGEMENT</span>
                            <h3>Update Availability</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={updateAvailability}
                    >
                        <div className="form-group">
                            <label>Shipment ID</label>
                            <input
                                type="text"
                                value={availabilityShipmentId}
                                onChange={(e) =>
                                    setAvailabilityShipmentId(e.target.value)
                                }
                                placeholder="0x..."
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label>Product Availability</label>
                            <select
                                value={String(isAvailable)}
                                onChange={(e) =>
                                    setIsAvailable(e.target.value === "true")
                                }
                            >
                                <option value="true">Available</option>
                                <option value="false">Unavailable</option>
                            </select>
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            Update Availability
                        </button>
                    </form>
                </div>

                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">RETAIL RECORDS</span>
                            <h3>Look Up Product</h3>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={lookupRecord}
                    >
                        <div className="form-group">
                            <label>Shipment ID</label>
                            <input
                                type="text"
                                value={lookupId}
                                onChange={(e) =>
                                    setLookupId(e.target.value)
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
                            Look Up Record
                        </button>
                    </form>

                    {retailRecord !== null && (
                        <div className="shipment-record">
                            <h4>Retail Record</h4>

                            <div className="network-info">
                                <p>
                                    <strong>Shipment ID:</strong>{" "}
                                    {retailRecord.shipmentId}
                                </p>
                                <p>
                                    <strong>Cheese ID:</strong>{" "}
                                    {retailRecord.cheeseId}
                                </p>
                                <p>
                                    <strong>Retailer:</strong>{" "}
                                    {retailRecord.retailer}
                                </p>
                                <p>
                                    <strong>Quantity Received:</strong>{" "}
                                    {retailRecord.quantityReceived}
                                </p>
                                <p>
                                    <strong>Availability:</strong>{" "}
                                    {retailRecord.available
                                        ? "Available"
                                        : "Unavailable"}
                                </p>
                                <p>
                                    <strong>Receipt Confirmed:</strong>{" "}
                                    {retailRecord.received ? "Yes" : "No"}
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
