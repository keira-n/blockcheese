import { useState } from "react";
import type { SubmitEvent } from "react";
import { BrowserProvider, Contract } from "ethers";

import {
    MILK_BATCH_ADDRESS,
    MILK_BATCH_ABI
} from "../contracts/contractConfig";

interface FarmerProps {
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

export default function Farmer({
                                   account,
                                   isSepolia,
                                   walletRoles
                               }: FarmerProps) {
    const [batchId, setBatchId] = useState("");
    const [origin, setOrigin] = useState("");
    const [collectionDate, setCollectionDate] = useState("");
    const [quantityLitres, setQuantityLitres] = useState("");
    const [metadataURI, setMetadataURI] = useState("");

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState<
        "success" | "error" | ""
    >("");
    const [copiedId, setCopiedId] = useState(false);

    const isFarmer = walletRoles.includes("Farmer");

    async function copyBatchId() {
        if (!batchId) return;

        try {
            await navigator.clipboard.writeText(batchId);
            setCopiedId(true);
            window.setTimeout(() => setCopiedId(false), 2000);
        } catch {
            setMessage("Unable to copy the batch ID. Please copy it manually.");
            setMessageType("error");
        }
    }

    const registerMilkBatch = async (
        event: SubmitEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        setMessage("");
        setMessageType("");
        setCopiedId(false);

        if (!account) {
            setMessage("Please connect your MetaMask wallet first.");
            setMessageType("error");
            return;
        }

        if (!isSepolia) {
            setMessage("Please switch your wallet to Sepolia.");
            setMessageType("error");
            return;
        }

        if (!isFarmer) {
            setMessage(
                "Your connected wallet does not have the Farmer role."
            );
            setMessageType("error");
            return;
        }

        if (!window.ethereum) {
            setMessage("MetaMask was not detected.");
            setMessageType("error");
            return;
        }

        if (!origin.trim()) {
            setMessage("Please enter the milk origin.");
            setMessageType("error");
            return;
        }

        if (!collectionDate) {
            setMessage("Please select a collection date.");
            setMessageType("error");
            return;
        }

        const quantity = Number(quantityLitres);

        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
            setMessage("Quantity must be a positive whole number.");
            setMessageType("error");
            return;
        }

        const dateTimestamp = Math.floor(
            new Date(`${collectionDate}T00:00:00`).getTime() / 1000
        );

        if (!Number.isSafeInteger(dateTimestamp) || dateTimestamp <= 0) {
            setMessage("Please enter a valid collection date.");
            setMessageType("error");
            return;
        }

        let generatedBatchId = "";
        let transactionHash = "";
        let blockchainConfirmed = false;

        try {
            setIsSubmitting(true);

            setMessage("Generating a unique milk batch ID...");
            setMessageType("success");

            const idResponse = await fetch(
                `${API_BASE_URL}/api/ids/milk`,
                { method: "POST" }
            );

            const idData =
                await idResponse.json() as GeneratedIdResponse;

            if (!idResponse.ok || !idData.success || !idData.id) {
                throw new Error(
                    idData.message || "Unable to generate a batch ID."
                );
            }

            generatedBatchId = idData.id;

            if (!/^0x[0-9a-fA-F]{64}$/.test(generatedBatchId)) {
                throw new Error(
                    "The backend returned an invalid batch ID."
                );
            }

            setBatchId(generatedBatchId);

            const provider = new BrowserProvider(
                window.ethereum as any
            );

            const signer = await provider.getSigner();
            const signerAddress = await signer.getAddress();

            if (
                signerAddress.toLowerCase() !== account.toLowerCase()
            ) {
                throw new Error(
                    "The connected MetaMask account has changed. Please reconnect your wallet."
                );
            }

            const milkBatchContract = new Contract(
                MILK_BATCH_ADDRESS,
                MILK_BATCH_ABI,
                signer
            );

            const batchExists =
                await milkBatchContract.milkBatchExists(
                    generatedBatchId
                );

            if (batchExists) {
                throw new Error(
                    "The generated batch ID already exists on the blockchain. Please try again."
                );
            }

            setMessage(
                "Please confirm the milk batch transaction in MetaMask..."
            );

            const transaction =
                await milkBatchContract.registerMilkBatch(
                    generatedBatchId,
                    origin.trim(),
                    BigInt(dateTimestamp),
                    BigInt(quantity),
                    metadataURI.trim()
                );

            transactionHash = transaction.hash;

            setMessage(
                "Transaction submitted. Waiting for blockchain confirmation..."
            );

            const receipt = await transaction.wait();

            if (!receipt || receipt.status !== 1) {
                throw new Error("The blockchain transaction failed.");
            }

            blockchainConfirmed = true;

            setMessage(
                "Blockchain confirmed. Saving milk batch to the database..."
            );

            const databaseResponse = await fetch(
                `${API_BASE_URL}/api/milk-batches`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        id: generatedBatchId,
                        farmerAddress: signerAddress,
                        origin: origin.trim(),
                        productionDate: dateTimestamp,
                        quantity,
                        metadataUri: metadataURI.trim(),
                        transactionHash
                    })
                }
            );

            const databaseData =
                await databaseResponse.json() as ApiResponse;

            if (!databaseResponse.ok || !databaseData.success) {
                throw new Error(
                    databaseData.message ||
                    "Unable to save the milk batch to the database."
                );
            }

            setMessage(
                `Milk batch successfully registered!\nBatch ID: ${generatedBatchId}`
            );
            setMessageType("success");

            setOrigin("");
            setCollectionDate("");
            setQuantityLitres("");
            setMetadataURI("");
        } catch (error: any) {
            console.error("Milk batch registration failed:", error);

            const errorMessage =
                error?.reason ||
                error?.shortMessage ||
                error?.message ||
                "Unable to register the milk batch.";

            if (blockchainConfirmed) {
                setMessage(
                    `The milk batch was successfully registered on the blockchain, 
                    but its database record could not be saved.\n\nBatch ID: ${generatedBatchId}\n
                    Transaction: ${transactionHash}\n\nDatabase error: ${errorMessage}`
                );
            } else {
                setMessage(errorMessage);
            }

            setMessageType("error");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <section className="content">
            <div className="content-heading">
                <span className="eyebrow">
                    BLOCKCHEESE MANAGEMENT
                </span>

                <h1>Farmer Management</h1>

                <p>
                    Register and manage milk batches entering
                    the BlockCheese supply chain.
                </p>
            </div>

            {!account ? (
                <div className="panel placeholder-panel">
                    <h3>Wallet Not Connected</h3>
                    <p>
                        Connect your MetaMask wallet to access
                        Farmer Management.
                    </p>
                </div>
            ) : !isSepolia ? (
                <div className="panel placeholder-panel">
                    <h3>Incorrect Network</h3>
                    <p>
                        Switch to Ethereum Sepolia to use the
                        Farmer Management functions.
                    </p>
                </div>
            ) : !isFarmer ? (
                <div className="panel placeholder-panel">
                    <h3>Farmer Access Required</h3>
                    <p>
                        Your connected wallet is not registered
                        with the Farmer role.
                    </p>
                </div>
            ) : (
                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <h3>Register Milk Batch</h3>
                            <p>
                                Record a new milk batch on the
                                Ethereum blockchain.
                            </p>
                        </div>
                    </div>

                    <form
                        className="management-form"
                        onSubmit={registerMilkBatch}
                    >
                        <div className="form-group">
                            <label htmlFor="batchId">
                                Generated Batch ID
                            </label>

                            <div className="generated-id-field">
                                <input
                                    id="batchId"
                                    type="text"
                                    value={batchId}
                                    placeholder="Automatically generated during registration"
                                    readOnly
                                />

                                <button
                                    type="button"
                                    className="copy-button"
                                    onClick={copyBatchId}
                                    disabled={!batchId}
                                >
                                    {copiedId ? "Copied" : "Copy"}
                                </button>
                            </div>

                            <small>
                                A unique 32-byte hexadecimal ID will be
                                generated automatically. It cannot be edited.
                            </small>
                        </div>

                        <div className="form-group">
                            <label htmlFor="origin">Milk Origin</label>

                            <input
                                id="origin"
                                type="text"
                                value={origin}
                                onChange={(event) =>
                                    setOrigin(event.target.value)
                                }
                                placeholder="Farm or collection location"
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="collectionDate">
                                Collection Date
                            </label>

                            <input
                                id="collectionDate"
                                type="date"
                                value={collectionDate}
                                onChange={(event) =>
                                    setCollectionDate(event.target.value)
                                }
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="quantityLitres">
                                Quantity (Litres)
                            </label>

                            <input
                                id="quantityLitres"
                                type="number"
                                min="1"
                                step="1"
                                value={quantityLitres}
                                onChange={(event) =>
                                    setQuantityLitres(event.target.value)
                                }
                                placeholder="e.g. 500"
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="metadataURI">
                                Metadata URI
                            </label>

                            <input
                                id="metadataURI"
                                type="text"
                                value={metadataURI}
                                onChange={(event) =>
                                    setMetadataURI(event.target.value)
                                }
                                placeholder="Optional metadata URL"
                            />

                            <small>
                                Optional reference to additional batch
                                information.
                            </small>
                        </div>

                        {message && (
                            <div
                                role="alert"
                                className={`form-message ${messageType}`}
                                style={{ whiteSpace: "pre-line" }}
                            >
                                {message}
                            </div>
                        )}

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSubmitting}
                        >
                            {isSubmitting
                                ? "Processing Registration..."
                                : "Register Milk Batch"}
                        </button>
                    </form>
                </div>
            )}
        </section>
    );
}