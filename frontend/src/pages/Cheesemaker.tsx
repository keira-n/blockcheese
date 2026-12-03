import { useState } from "react";
import type { SubmitEvent } from "react";
import {
    BrowserProvider,
    Contract,
    isHexString
} from "ethers";

import {
    CHEESE_PRODUCTION_ADDRESS,
    CHEESE_PRODUCTION_ABI
} from "../contracts/contractConfig";

interface CheesemakerProps {
    account: string | null;
    isSepolia: boolean;
    walletRoles: string[];
}

type RequiredRole = "Cheesemaker" | "Admin";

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

export default function Cheesemaker({
                                        account,
                                        isSepolia,
                                        walletRoles
                                    }: CheesemakerProps) {
    const [cheeseId, setCheeseId] = useState("");
    const [milkBatchId, setMilkBatchId] = useState("");
    const [cheeseType, setCheeseType] = useState("");
    const [quantityKg, setQuantityKg] = useState("");

    const [lookupId, setLookupId] = useState("");
    const [cheeseRecord, setCheeseRecord] = useState<unknown>(null);

    const [agingCheeseId, setAgingCheeseId] = useState("");
    const [durationDays, setDurationDays] = useState("");

    const [storageCheeseId, setStorageCheeseId] = useState("");
    const [temperature, setTemperature] = useState("");
    const [humidity, setHumidity] = useState("");

    const [completionCheeseId, setCompletionCheeseId] = useState("");
    const [testingCheeseId, setTestingCheeseId] = useState("");

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");
    const [copiedId, setCopiedId] = useState(false);

    const hasRole = walletRoles.includes("Cheesemaker");
    const hasAdminRole = walletRoles.includes("Admin");
    const hasPageAccess = hasRole || hasAdminRole;

    function showMessage(text: string, type: string) {
        setMessage(text);
        setMessageType(type);
    }

    async function copyCheeseId() {
        if (!cheeseId) return;

        try {
            await navigator.clipboard.writeText(cheeseId);
            setCopiedId(true);
            window.setTimeout(() => setCopiedId(false), 2000);
        } catch {
            showMessage(
                "Unable to copy the cheese ID. Please copy it manually.",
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
                CHEESE_PRODUCTION_ADDRESS,
                CHEESE_PRODUCTION_ABI,
                signer
            );
        }

        return new Contract(
            CHEESE_PRODUCTION_ADDRESS,
            CHEESE_PRODUCTION_ABI,
            provider
        );
    }

    async function handleTransaction(
        operation: (contract: Contract) => Promise<unknown>,
        successMessage: string,
        requiredRole: RequiredRole = "Cheesemaker"
    ): Promise<string | false> {
        try {
            if (!account) {
                throw new Error("Connect your wallet first.");
            }

            if (!isSepolia) {
                throw new Error("Please switch to the Sepolia network.");
            }

            const hasRequiredRole =
                requiredRole === "Admin"
                    ? hasAdminRole
                    : hasRole;

            if (!hasRequiredRole) {
                throw new Error(
                    `Your wallet does not have the ${requiredRole} role.`
                );
            }

            setIsSubmitting(true);
            setMessage("");

            const contract = await getContract(true);
            const transaction = await operation(contract);

            const tx = transaction as {
                hash: string;
                wait: () => Promise<{ status?: number } | null>;
            };

            const receipt = await tx.wait();

            if (!receipt || receipt.status !== 1) {
                throw new Error(
                    "Transaction was not successfully confirmed."
                );
            }

            showMessage(successMessage, "success");
            return tx.hash;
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

    async function registerCheese(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        let generatedCheeseId = "";
        let transactionHash = "";

        try {
            if (!account) {
                throw new Error("Connect your wallet first.");
            }

            if (!isSepolia) {
                throw new Error("Please switch to the Sepolia network.");
            }

            if (!hasRole) {
                throw new Error(
                    "Your wallet does not have the Cheesemaker role."
                );
            }

            validateBytes32(milkBatchId, "Milk batch ID");

            if (!cheeseType.trim()) {
                throw new Error("Please enter the cheese type.");
            }

            const quantity = Number(quantityKg);

            if (!Number.isSafeInteger(quantity) || quantity <= 0) {
                throw new Error(
                    "Quantity must be a positive whole number."
                );
            }

            setIsSubmitting(true);
            setMessage("");
            setCopiedId(false);

            showMessage(
                "Generating a unique cheese batch ID...",
                "success"
            );

            const idResponse = await fetch(
                `${API_BASE_URL}/api/ids/cheese`,
                { method: "POST" }
            );

            const idData =
                await idResponse.json() as GeneratedIdResponse;

            if (!idResponse.ok || !idData.success || !idData.id) {
                throw new Error(
                    idData.message ||
                    "Unable to generate a cheese batch ID."
                );
            }

            generatedCheeseId = idData.id;
            validateBytes32(generatedCheeseId, "Generated cheese ID");
            setCheeseId(generatedCheeseId);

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

            const contract = new Contract(
                CHEESE_PRODUCTION_ADDRESS,
                CHEESE_PRODUCTION_ABI,
                signer
            );

            showMessage(
                "Please confirm the cheese production transaction in MetaMask...",
                "success"
            );

            const transaction = await contract.registerCheese(
                generatedCheeseId,
                milkBatchId,
                cheeseType.trim(),
                quantity
            );

            transactionHash = transaction.hash;

            showMessage(
                "Transaction submitted. Waiting for blockchain confirmation...",
                "success"
            );

            const receipt = await transaction.wait();

            if (!receipt || receipt.status !== 1) {
                throw new Error("Blockchain transaction failed.");
            }

            showMessage(
                "Blockchain confirmed. Saving cheese batch to the database...",
                "success"
            );

            const databaseResponse = await fetch(
                `${API_BASE_URL}/api/cheese-batches`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        id: generatedCheeseId,
                        milkBatchId,
                        cheesemakerAddress: signerAddress,
                        cheeseType: cheeseType.trim(),
                        quantity,
                        transactionHash
                    })
                }
            );

            const databaseData =
                await databaseResponse.json() as ApiResponse;

            if (!databaseResponse.ok || !databaseData.success) {
                throw new Error(
                    databaseData.message ||
                    "Unable to save the cheese batch to the database."
                );
            }

            showMessage(
                `Cheese batch successfully registered!\nBatch ID: ${generatedCheeseId}`,
                "success"
            );

            setMilkBatchId("");
            setCheeseType("");
            setQuantityKg("");
        } catch (error) {
            console.error("Cheese registration failed:", error);

            const errorMessage =
                error instanceof Error
                    ? error.message
                    : "An unexpected error occurred.";

            if (transactionHash) {
                showMessage(
                    `The cheese batch was registered on the blockchain, 
                    but its database record could not be saved.\n\nCheese ID: ${generatedCheeseId}\n
                    Transaction: ${transactionHash}\n\nError: ${errorMessage}`,
                    "error"
                );
            } else {
                showMessage(errorMessage, "error");
            }
        } finally {
            setIsSubmitting(false);
        }
    }

    async function lookupCheese(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        try {
            validateBytes32(lookupId, "Cheese ID");

            setIsSubmitting(true);
            setMessage("");

            const contract = await getContract(false);
            const result = await contract.getCheese(lookupId);

            setCheeseRecord(result);
            showMessage("Cheese record retrieved successfully.", "success");
        } catch (error) {
            setCheeseRecord(null);

            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to retrieve cheese record.",
                "error"
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function startAging(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        try {
            validateBytes32(agingCheeseId, "Cheese ID");

            const duration = Number(durationDays);

            if (!Number.isSafeInteger(duration) || duration <= 0) {
                throw new Error(
                    "Ageing duration must be a positive whole number."
                );
            }

            const success = await handleTransaction(
                (contract) =>
                    contract.startAging(agingCheeseId, duration),
                "Ageing process started successfully."
            );

            if (success) {
                setAgingCheeseId("");
                setDurationDays("");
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

    async function updateStorage(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        try {
            validateBytes32(storageCheeseId, "Cheese ID");

            const temp = Number(temperature);
            const humidityValue = Number(humidity);

            if (!Number.isSafeInteger(temp)) {
                throw new Error("Temperature must be a whole number.");
            }

            if (
                !Number.isSafeInteger(humidityValue) ||
                humidityValue < 0
            ) {
                throw new Error(
                    "Humidity must be a non-negative whole number."
                );
            }

            const success = await handleTransaction(
                (contract) =>
                    contract.updateStorageConditions(
                        storageCheeseId,
                        temp,
                        humidityValue
                    ),
                "Storage conditions updated successfully."
            );

            if (success) {
                setStorageCheeseId("");
                setTemperature("");
                setHumidity("");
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

    async function completeAging(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        try {
            validateBytes32(completionCheeseId, "Cheese ID");

            const success = await handleTransaction(
                (contract) =>
                    contract.completeAging(completionCheeseId),
                "Ageing completed successfully."
            );

            if (success) {
                setCompletionCheeseId("");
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

    async function skipAgingForTesting(
        event: SubmitEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        try {
            validateBytes32(testingCheeseId, "Cheese ID");

            const success = await handleTransaction(
                (contract) =>
                    contract.skipAgingForTesting(testingCheeseId),
                "Ageing skipped successfully. The cheese batch is now marked as completed.",
                "Admin"
            );

            if (success) {
                setTestingCheeseId("");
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

    if (!account || !isSepolia || !hasPageAccess) {
        const title = !account
            ? "Wallet Not Connected"
            : !isSepolia
                ? "Incorrect Network"
                : "Access Restricted";

        const description = !account
            ? "Connect your MetaMask wallet to access cheesemaker functions."
            : !isSepolia
                ? "Switch your wallet to the Sepolia test network."
                : "Your connected wallet does not have the Cheesemaker or Admin role.";

        return (
            <section className="content">
                <div className="content-heading">
                    <span className="eyebrow">CHEESE PRODUCTION</span>
                    <h1>Cheesemaker</h1>
                    <p>Manage cheese production and ageing.</p>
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
                <span className="eyebrow">PRODUCTION MANAGEMENT</span>
                <h1>Cheesemaker</h1>
                <p>
                    Register cheese batches, manage ageing and monitor
                    storage conditions.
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

            {hasRole && (
                <div className="cheesemaker-grid">
                    <div className="panel management-panel">
                        <div className="panel-header">
                            <div>
                                <span className="eyebrow">NEW PRODUCTION</span>
                                <h3>Register Cheese</h3>
                            </div>
                        </div>

                        <form
                            className="management-form"
                            onSubmit={registerCheese}
                        >
                            <div className="form-group">
                                <label>Cheese Batch ID</label>

                                <div className="generated-id-field">
                                    <input
                                        type="text"
                                        value={cheeseId}
                                        placeholder="Automatically generated during registration"
                                        readOnly
                                    />

                                    <button
                                        type="button"
                                        className="copy-button"
                                        onClick={copyCheeseId}
                                        disabled={!cheeseId}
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
                                <label>Milk Batch ID</label>
                                <input
                                    type="text"
                                    value={milkBatchId}
                                    onChange={(event) =>
                                        setMilkBatchId(event.target.value)
                                    }
                                    placeholder="0x..."
                                    required
                                />
                                <small>Enter the source milk batch ID.</small>
                            </div>

                            <div className="form-group">
                                <label>Cheese Type</label>
                                <input
                                    type="text"
                                    value={cheeseType}
                                    onChange={(event) =>
                                        setCheeseType(event.target.value)
                                    }
                                    placeholder="e.g. Cheddar"
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label>Quantity (kg)</label>
                                <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={quantityKg}
                                    onChange={(event) =>
                                        setQuantityKg(event.target.value)
                                    }
                                    placeholder="e.g. 50"
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                className="submit-button"
                                disabled={isSubmitting}
                            >
                                {isSubmitting
                                    ? "Processing Registration..."
                                    : "Register Cheese Batch"}
                            </button>
                        </form>
                    </div>

                    <div className="panel management-panel">
                        <div className="panel-header">
                            <div>
                                <span className="eyebrow">BATCH RECORDS</span>
                                <h3>Look Up Cheese</h3>
                            </div>
                        </div>

                        <form
                            className="management-form"
                            onSubmit={lookupCheese}
                        >
                            <div className="form-group">
                                <label>Cheese Batch ID</label>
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
                                Look Up Batch
                            </button>
                        </form>

                        {cheeseRecord !== null && (
                            <div className="cheese-record">
                                <h4>Retrieved Record</h4>
                                <pre>
                                    {JSON.stringify(
                                        cheeseRecord,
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

                    <div className="panel management-panel">
                        <div className="panel-header">
                            <div>
                                <span className="eyebrow">AGEING MANAGEMENT</span>
                                <h3>Start Ageing</h3>
                            </div>
                        </div>

                        <form
                            className="management-form"
                            onSubmit={startAging}
                        >
                            <div className="form-group">
                                <label>Cheese Batch ID</label>
                                <input
                                    type="text"
                                    value={agingCheeseId}
                                    onChange={(event) =>
                                        setAgingCheeseId(event.target.value)
                                    }
                                    placeholder="0x..."
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label>Ageing Duration (days)</label>
                                <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={durationDays}
                                    onChange={(event) =>
                                        setDurationDays(event.target.value)
                                    }
                                    placeholder="e.g. 90"
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                className="submit-button"
                                disabled={isSubmitting}
                            >
                                Start Ageing
                            </button>
                        </form>
                    </div>

                    <div className="panel management-panel">
                        <div className="panel-header">
                            <div>
                                <span className="eyebrow">STORAGE MANAGEMENT</span>
                                <h3>Update Conditions</h3>
                            </div>
                        </div>

                        <form
                            className="management-form"
                            onSubmit={updateStorage}
                        >
                            <div className="form-group">
                                <label>Cheese Batch ID</label>
                                <input
                                    type="text"
                                    value={storageCheeseId}
                                    onChange={(event) =>
                                        setStorageCheeseId(event.target.value)
                                    }
                                    placeholder="0x..."
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label>Temperature</label>
                                <input
                                    type="number"
                                    step="1"
                                    value={temperature}
                                    onChange={(event) =>
                                        setTemperature(event.target.value)
                                    }
                                    placeholder="Temperature value"
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label>Humidity</label>
                                <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={humidity}
                                    onChange={(event) =>
                                        setHumidity(event.target.value)
                                    }
                                    placeholder="Humidity value"
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                className="submit-button"
                                disabled={isSubmitting}
                            >
                                Update Storage Conditions
                            </button>
                        </form>
                    </div>

                    <div className="panel management-panel">
                        <div className="panel-header">
                            <div>
                                <span className="eyebrow">PRODUCTION COMPLETION</span>
                                <h3>Complete Ageing</h3>
                            </div>
                        </div>

                        <form
                            className="management-form"
                            onSubmit={completeAging}
                        >
                            <div className="form-group">
                                <label>Cheese Batch ID</label>
                                <input
                                    type="text"
                                    value={completionCheeseId}
                                    onChange={(event) =>
                                        setCompletionCheeseId(event.target.value)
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
                                Complete Ageing
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {hasAdminRole && (
                <div className="panel management-panel">
                    <div className="panel-header">
                        <div>
                            <span className="eyebrow">ADMINISTRATOR TESTING</span>
                            <h3>Skip Ageing</h3>
                        </div>
                    </div>

                    <p>
                        Testing function: mark an existing cheese batch as
                        having completed its ageing process without waiting
                        for the configured ageing duration.
                    </p>

                    <form
                        className="management-form"
                        onSubmit={skipAgingForTesting}
                    >
                        <div className="form-group">
                            <label>Cheese Batch ID</label>
                            <input
                                type="text"
                                value={testingCheeseId}
                                onChange={(event) =>
                                    setTestingCheeseId(event.target.value)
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
                            {isSubmitting
                                ? "Processing..."
                                : "Skip Ageing (Testing)"}
                        </button>
                    </form>
                </div>
            )}
        </section>
    );
}