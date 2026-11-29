import { useEffect, useState } from "react";
import type { SubmitEvent } from "react";
import {
    JsonRpcProvider,
    Contract,
    isHexString
} from "ethers";

import {
    MILK_BATCH_ADDRESS,
    MILK_BATCH_ABI,
    CHEESE_PRODUCTION_ADDRESS,
    CHEESE_PRODUCTION_ABI,
    DISTRIBUTION_ADDRESS,
    DISTRIBUTION_ABI,
    RETAIL_ADDRESS,
    RETAIL_ABI
} from "../contracts/contractConfig";

interface TraceabilityProps {
    account: string | null;
    isSepolia: boolean;
    walletRoles: string[];
}

interface ApiResponse<T> {
    success: boolean;
    data: T[];
    message?: string;
}

interface MilkBatchIndex {
    id: string;
    transaction_hash: string;
    status: string;
    origin: string;
    farmer_address: string;
}

interface CheeseBatchIndex {
    id: string;
    milk_batch_id: string;
    transaction_hash: string;
    status: string;
}

interface ShipmentIndex {
    id: string;
    cheese_id: string;
    transaction_hash: string;
    status: string;
}

interface TracedCheese {
    data: any;
    index: CheeseBatchIndex;
}

interface TracedShipment {
    data: any;
    index: ShipmentIndex;
    retail: any | null;
}

interface TraceRecord {
    milk: any;
    milkIndex: MilkBatchIndex;
    cheeses: TracedCheese[];
    shipments: Record<string, TracedShipment[]>;
}

const API_BASE_URL = "http://localhost:5000";

const SEPOLIA_RPC_URL =
    "https://ethereum-sepolia-rpc.publicnode.com";

export default function Traceability(_props: TraceabilityProps) {
    const [milkBatches, setMilkBatches] = useState<MilkBatchIndex[]>([]);
    const [cheeseBatches, setCheeseBatches] = useState<CheeseBatchIndex[]>([]);
    const [shipmentBatches, setShipmentBatches] = useState<ShipmentIndex[]>([]);

    const [batchId, setBatchId] = useState("");
    const [traceRecord, setTraceRecord] = useState<TraceRecord | null>(null);

    const [isLoading, setIsLoading] = useState(true);
    const [isSearching, setIsSearching] = useState(false);

    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");

    useEffect(() => {
        loadTraceabilityIndexes();
    }, []);

    function showMessage(text: string, type: string) {
        setMessage(text);
        setMessageType(type);
    }

    async function fetchApiData<T>(endpoint: string): Promise<T[]> {
        const response = await fetch(`${API_BASE_URL}${endpoint}`);

        const result: ApiResponse<T> = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(
                result.message || `Unable to retrieve ${endpoint}.`
            );
        }

        return result.data || [];
    }

    async function loadTraceabilityIndexes() {
        try {
            setIsLoading(true);
            setMessage("");

            const [milkData, cheeseData, shipmentData] =
                await Promise.all([
                    fetchApiData<MilkBatchIndex>("/api/milk-batches"),
                    fetchApiData<CheeseBatchIndex>("/api/cheese-batches"),
                    fetchApiData<ShipmentIndex>("/api/shipments")
                ]);

            setMilkBatches(milkData);
            setCheeseBatches(cheeseData);
            setShipmentBatches(shipmentData);

            showMessage(
                "Available batch references loaded successfully.",
                "success"
            );
        } catch (error) {
            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to load batch references.",
                "error"
            );
        } finally {
            setIsLoading(false);
        }
    }

    function createProvider() {
        return new JsonRpcProvider(SEPOLIA_RPC_URL);
    }

    function formatDate(timestamp: bigint | number | string) {
        const value = Number(timestamp);

        if (!value) {
            return "Not recorded";
        }

        return new Date(value * 1000).toLocaleString();
    }

    function shortenAddress(address: string) {
        if (!address) return "Not recorded";

        return `${address.slice(0, 6)}...${address.slice(-4)}`;
    }

    function transactionLink(hash: string) {
        return `https://sepolia.etherscan.io/tx/${hash}`;
    }

    async function traceBatch(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            const searchId = batchId.trim();

            if (!isHexString(searchId, 32)) {
                throw new Error("Select a valid milk batch.");
            }

            setIsSearching(true);
            setTraceRecord(null);
            setMessage("");

            const milkIndex = milkBatches.find(
                (record) =>
                    record.id.toLowerCase() === searchId.toLowerCase()
            );

            if (!milkIndex) {
                throw new Error("Milk batch reference not found.");
            }

            const provider = createProvider();

            const milkContract = new Contract(
                MILK_BATCH_ADDRESS,
                MILK_BATCH_ABI,
                provider
            );

            const cheeseContract = new Contract(
                CHEESE_PRODUCTION_ADDRESS,
                CHEESE_PRODUCTION_ABI,
                provider
            );

            const distributionContract = new Contract(
                DISTRIBUTION_ADDRESS,
                DISTRIBUTION_ABI,
                provider
            );

            const retailContract = new Contract(
                RETAIL_ADDRESS,
                RETAIL_ABI,
                provider
            );

            // 1. Retrieve the authoritative milk record from Sepolia.
            const milk = await milkContract.getMilkBatch(searchId);

            if (!milk.exists) {
                throw new Error(
                    "This milk batch reference exists in the database, " +
                    "but the batch could not be found on the blockchain."
                );
            }

            // 2. Use the database only to discover candidate cheese IDs.
            const candidateCheeses = cheeseBatches.filter(
                (cheese) =>
                    cheese.milk_batch_id.toLowerCase() ===
                    searchId.toLowerCase()
            );

            // Verify every cheese record directly against its contract.
            const cheeseResults = await Promise.all(
                candidateCheeses.map(async (index) => {
                    const cheese = await cheeseContract.getCheese(index.id);

                    if (!cheese.exists) {
                        return null;
                    }

                    if (
                        cheese.milkBatchId.toLowerCase() !==
                        searchId.toLowerCase()
                    ) {
                        return null;
                    }

                    return {
                        data: cheese,
                        index
                    };
                })
            );

            const validCheeses = cheeseResults.filter(
                (record): record is TracedCheese => record !== null
            );

            // 3. Find candidate shipments using the cheese IDs.
            const shipmentResults: Record<string, TracedShipment[]> = {};

            for (const cheese of validCheeses) {
                const cheeseId = cheese.index.id;

                const candidateShipments = shipmentBatches.filter(
                    (shipment) =>
                        shipment.cheese_id.toLowerCase() ===
                        cheeseId.toLowerCase()
                );

                const verifiedShipments = await Promise.all(
                    candidateShipments.map(async (index) => {
                        const shipment =
                            await distributionContract.getShipment(index.id);

                        if (!shipment.exists) {
                            return null;
                        }

                        if (
                            shipment.cheeseId.toLowerCase() !==
                            cheeseId.toLowerCase()
                        ) {
                            return null;
                        }

                        // 4. Retrieve the retail receipt directly from Sepolia.
                        let retail = null;

                        try {
                            const record =
                                await retailContract.getRetailRecord(index.id);

                            if (record.received) {
                                retail = record;
                            }
                        } catch {
                            // A shipment may not have reached retail yet.
                        }

                        return {
                            data: shipment,
                            index,
                            retail
                        };
                    })
                );

                shipmentResults[cheeseId] = verifiedShipments.filter(
                    (record): record is TracedShipment => record !== null
                );
            }

            setTraceRecord({
                milk,
                milkIndex,
                cheeses: validCheeses,
                shipments: shipmentResults
            });

            showMessage(
                "Blockchain records successfully verified and retrieved.",
                "success"
            );
        } catch (error) {
            setTraceRecord(null);

            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to trace this product.",
                "error"
            );
        } finally {
            setIsSearching(false);
        }
    }

    const selectedMilkIndex = milkBatches.find(
        (milk) =>
            milk.id.toLowerCase() === batchId.toLowerCase()
    );

    return (
        <section className="content">
            <div className="content-heading">
                <span className="eyebrow">SUPPLY CHAIN TRANSPARENCY</span>
                <h1>Product Traceability</h1>
                <p>
                    Follow products from farm collection through cheese
                    production, distribution and retail.
                </p>
            </div>

            <div className="panel management-panel trace-search-panel">
                <div className="panel-header">
                    <div>
                        <span className="eyebrow">BATCH SEARCH</span>
                        <h3>Trace a Milk Batch</h3>
                    </div>

                    <button
                        type="button"
                        className="submit-button"
                        onClick={loadTraceabilityIndexes}
                        disabled={isLoading || isSearching}
                    >
                        Refresh Records
                    </button>
                </div>

                {isLoading ? (
                    <p className="trace-hint">
                        Loading available batch references...
                    </p>
                ) : milkBatches.length === 0 ? (
                    <p className="trace-empty">
                        No milk batch references are currently available.
                    </p>
                ) : (
                    <form
                        className="management-form"
                        onSubmit={traceBatch}
                    >
                        <div className="form-group">
                            <label>Select Milk Batch</label>

                            <select
                                value={batchId}
                                onChange={(e) => {
                                    setBatchId(e.target.value);
                                    setTraceRecord(null);
                                    setMessage("");
                                }}
                                required
                            >
                                <option value="">
                                    Select a milk batch
                                </option>

                                {milkBatches.map((milk) => (
                                    <option
                                        key={milk.id}
                                        value={milk.id}
                                    >
                                        {milk.origin} — {shortenAddress(milk.id)}
                                    </option>
                                ))}
                            </select>

                            {selectedMilkIndex && (
                                <small>
                                    Batch ID: {selectedMilkIndex.id}
                                </small>
                            )}
                        </div>

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={isSearching || !batchId}
                        >
                            {isSearching
                                ? "Verifying Blockchain Records..."
                                : "Trace Product"}
                        </button>
                    </form>
                )}

                <p className="trace-hint">
                    Batch references are used to locate records. All displayed
                    supply-chain records are retrieved from Sepolia.
                </p>
            </div>

            {message && (
                <div className={`form-message ${messageType}`}>
                    {message}
                </div>
            )}

            {traceRecord && (
                <div className="trace-results">
                    <div className="trace-timeline">

                        {/* Stage 1: Farm collection */}
                        <div className="trace-stage">
                            <div className="trace-stage-marker">01</div>

                            <div className="trace-stage-content">
                                <span className="eyebrow">
                                    FARM COLLECTION
                                </span>

                                <h3>Milk Batch Registered</h3>

                                <div className="trace-details">
                                    <p>
                                        <strong>Batch ID:</strong>{" "}
                                        {traceRecord.milk.batchId}
                                    </p>

                                    <p>
                                        <strong>Farmer:</strong>{" "}
                                        {shortenAddress(
                                            traceRecord.milk.farmer
                                        )}
                                    </p>

                                    <p>
                                        <strong>Origin:</strong>{" "}
                                        {traceRecord.milk.origin}
                                    </p>

                                    <p>
                                        <strong>Collection Date:</strong>{" "}
                                        {formatDate(
                                            traceRecord.milk.collectionDate
                                        )}
                                    </p>

                                    <p>
                                        <strong>Quantity:</strong>{" "}
                                        {traceRecord.milk.quantityLitres.toString()} litres
                                    </p>

                                    <p>
                                        <strong>Verification:</strong>{" "}
                                        Confirmed on Sepolia
                                    </p>

                                    <p>
                                        <strong>Transaction:</strong>{" "}
                                        <a
                                            href={transactionLink(
                                                traceRecord.milkIndex.transaction_hash
                                            )}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            View on Etherscan
                                        </a>
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Stage 2: Cheese production */}
                        <div className="trace-stage">
                            <div className="trace-stage-marker">02</div>

                            <div className="trace-stage-content">
                                <span className="eyebrow">
                                    CHEESE PRODUCTION
                                </span>

                                <h3>Cheese Batches</h3>

                                {traceRecord.cheeses.length === 0 ? (
                                    <p className="trace-empty">
                                        No verified cheese batches have been
                                        registered using this milk batch.
                                    </p>
                                ) : (
                                    <div className="trace-card-list">
                                        {traceRecord.cheeses.map((cheese) => (
                                            <div
                                                className="trace-item"
                                                key={cheese.index.id}
                                            >
                                                <h4>
                                                    {cheese.data.cheeseType}
                                                </h4>

                                                <p>
                                                    <strong>Cheese ID:</strong>{" "}
                                                    {cheese.data.id}
                                                </p>

                                                <p>
                                                    <strong>Cheesemaker:</strong>{" "}
                                                    {shortenAddress(
                                                        cheese.data.cheesemaker
                                                    )}
                                                </p>

                                                <p>
                                                    <strong>Production Date:</strong>{" "}
                                                    {formatDate(
                                                        cheese.data.productionDate
                                                    )}
                                                </p>

                                                <p>
                                                    <strong>Quantity:</strong>{" "}
                                                    {cheese.data.quantityKg.toString()} kg
                                                </p>

                                                <p>
                                                    <strong>Ageing:</strong>{" "}
                                                    {cheese.data.agingCompleted
                                                        ? "Completed"
                                                        : "In progress"}
                                                </p>

                                                <p>
                                                    <strong>Storage Temperature:</strong>{" "}
                                                    {cheese.data.storageTemperature.toString()}
                                                </p>

                                                <p>
                                                    <strong>Storage Humidity:</strong>{" "}
                                                    {cheese.data.storageHumidity.toString()}
                                                </p>

                                                <p>
                                                    <strong>Verification:</strong>{" "}
                                                    Confirmed on Sepolia
                                                </p>

                                                <p>
                                                    <strong>Transaction:</strong>{" "}
                                                    <a
                                                        href={transactionLink(
                                                            cheese.index.transaction_hash
                                                        )}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                    >
                                                        View on Etherscan
                                                    </a>
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Stage 3: Distribution */}
                        <div className="trace-stage">
                            <div className="trace-stage-marker">03</div>

                            <div className="trace-stage-content">
                                <span className="eyebrow">
                                    DISTRIBUTION
                                </span>

                                <h3>Shipment Records</h3>

                                {Object.values(traceRecord.shipments).every(
                                    (records) => records.length === 0
                                ) ? (
                                    <p className="trace-empty">
                                        No verified shipments have been
                                        registered for these cheese batches.
                                    </p>
                                ) : (
                                    traceRecord.cheeses.map((cheese) => (
                                        <div
                                            className="trace-card-list"
                                            key={cheese.index.id}
                                        >
                                            {(
                                                traceRecord.shipments[
                                                    cheese.index.id
                                                    ] || []
                                            ).map((record) => (
                                                <div
                                                    className="trace-item"
                                                    key={record.index.id}
                                                >
                                                    <h4>
                                                        Shipment Record
                                                    </h4>

                                                    <p>
                                                        <strong>Shipment ID:</strong>{" "}
                                                        {record.data.shipmentId}
                                                    </p>

                                                    <p>
                                                        <strong>Distributor:</strong>{" "}
                                                        {shortenAddress(
                                                            record.data.distributor
                                                        )}
                                                    </p>

                                                    <p>
                                                        <strong>Retailer:</strong>{" "}
                                                        {shortenAddress(
                                                            record.data.retailer
                                                        )}
                                                    </p>

                                                    <p>
                                                        <strong>Destination:</strong>{" "}
                                                        {record.data.destination}
                                                    </p>

                                                    <p>
                                                        <strong>Dispatch Date:</strong>{" "}
                                                        {formatDate(
                                                            record.data.dispatchDate
                                                        )}
                                                    </p>

                                                    <p>
                                                        <strong>Verification:</strong>{" "}
                                                        Confirmed on Sepolia
                                                    </p>

                                                    <p>
                                                        <strong>Transaction:</strong>{" "}
                                                        <a
                                                            href={transactionLink(
                                                                record.index.transaction_hash
                                                            )}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                        >
                                                            View on Etherscan
                                                        </a>
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* Stage 4: Retail */}
                        <div className="trace-stage">
                            <div className="trace-stage-marker">04</div>

                            <div className="trace-stage-content">
                                <span className="eyebrow">RETAIL</span>

                                <h3>Retail Records</h3>

                                {Object.values(traceRecord.shipments).every(
                                    (records) =>
                                        records.every(
                                            (record) => !record.retail
                                        )
                                ) ? (
                                    <p className="trace-empty">
                                        No confirmed retail receipts have
                                        been found on the blockchain.
                                    </p>
                                ) : (
                                    Object.entries(
                                        traceRecord.shipments
                                    ).map(([cheeseId, records]) =>
                                        records
                                            .filter((record) => record.retail)
                                            .map((record) => (
                                                <div
                                                    className="trace-item"
                                                    key={`${cheeseId}-${record.index.id}-retail`}
                                                >
                                                    <h4>Retail Receipt</h4>

                                                    <p>
                                                        <strong>Shipment ID:</strong>{" "}
                                                        {record.retail.shipmentId}
                                                    </p>

                                                    <p>
                                                        <strong>Retailer:</strong>{" "}
                                                        {shortenAddress(
                                                            record.retail.retailer
                                                        )}
                                                    </p>

                                                    <p>
                                                        <strong>Quantity Received:</strong>{" "}
                                                        {record.retail.quantityReceived.toString()}
                                                    </p>

                                                    <p>
                                                        <strong>Availability:</strong>{" "}
                                                        {record.retail.available
                                                            ? "Available"
                                                            : "Unavailable"}
                                                    </p>

                                                    <p>
                                                        <strong>Receipt:</strong>{" "}
                                                        {record.retail.received
                                                            ? "Confirmed"
                                                            : "Pending"}
                                                    </p>
                                                </div>
                                            ))
                                    )
                                )}
                            </div>
                        </div>

                    </div>
                </div>
            )}
        </section>
    );
}
