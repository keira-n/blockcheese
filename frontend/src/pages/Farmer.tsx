import { useState } from "react";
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

function Farmer({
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

    const isFarmer = walletRoles.includes("Farmer");

    const registerMilkBatch = async (
        event: React.FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        setMessage("");
        setMessageType("");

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

        if (!/^0x[0-9a-fA-F]{64}$/.test(batchId.trim())) {
            setMessage(
                "Batch ID must be a valid 32-byte hexadecimal value starting with 0x."
            );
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

        if (!Number.isFinite(quantity) || quantity <= 0) {
            setMessage("Quantity must be greater than zero.");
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

        try {
            setIsSubmitting(true);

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

            const formattedBatchId = batchId.trim();

            const batchExists =
                await milkBatchContract.milkBatchExists(
                    formattedBatchId
                );

            if (batchExists) {
                throw new Error(
                    "A milk batch with this ID already exists."
                );
            }

            const transaction =
                await milkBatchContract.registerMilkBatch(
                    formattedBatchId,
                    origin.trim(),
                    BigInt(dateTimestamp),
                    BigInt(quantity),
                    metadataURI.trim()
                );

            setMessage(
                "Transaction submitted. Waiting for blockchain confirmation..."
            );
            setMessageType("success");

            await transaction.wait();

            setMessage(
                `Milk batch ${formattedBatchId} was successfully registered.`
            );
            setMessageType("success");

            setBatchId("");
            setOrigin("");
            setCollectionDate("");
            setQuantityLitres("");
            setMetadataURI("");
        } catch (error: any) {
            console.error(
                "Milk batch registration failed:",
                error
            );

            const errorMessage =
                error?.reason ||
                error?.shortMessage ||
                error?.message ||
                "Unable to register the milk batch.";

            setMessage(errorMessage);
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
                                Batch ID
                            </label>

                            <input
                                id="batchId"
                                type="text"
                                value={batchId}
                                onChange={(event) =>
                                    setBatchId(event.target.value)
                                }
                                placeholder="0x..."
                                maxLength={66}
                                required
                            />

                            <small>
                                Enter a unique 32-byte hexadecimal ID
                                beginning with 0x.
                            </small>
                        </div>

                        <div className="form-group">
                            <label htmlFor="origin">
                                Milk Origin
                            </label>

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
                                Optional reference to additional
                                batch information.
                            </small>
                        </div>

                        {message && (
                            <div
                                role="alert"
                                className={`form-message ${
                                    messageType
                                }`}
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
                                ? "Processing Transaction..."
                                : "Register Milk Batch"}
                        </button>
                    </form>
                </div>
            )}
        </section>
    );
}

export default Farmer;
