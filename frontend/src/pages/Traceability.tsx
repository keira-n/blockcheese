import { useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { QRCodeCanvas } from "qrcode.react";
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
    farmer_company_id: number | null;
    farmer_company_name: string | null;
}

interface CheeseBatchIndex {
    id: string;
    milk_batch_id: string;
    transaction_hash: string;
    status: string;
    cheesemaker_company_id: number | null;
    cheesemaker_company_name: string | null;
}

interface ShipmentIndex {
    id: string;
    cheese_id: string;
    transaction_hash: string;
    status: string;
    distributor_company_id: number | null;
    distributor_company_name: string | null;
    retailer_company_id: number | null;
    retailer_company_name: string | null;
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

const API_BASE_URL = "https://blockcheese-api.blockcheese.workers.dev";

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

    const qrCanvasRef = useRef<HTMLCanvasElement>(null);
    const routeBatchApplied = useRef(false);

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

    function participantIdentity(
        companyName: string | null | undefined,
        address: string
    ) {
        if (companyName) {
            return `${companyName} (${shortenAddress(address)})`;
        }

        return shortenAddress(address);
    }

    function transactionLink(hash: string) {
        return `https://sepolia.etherscan.io/tx/${hash}`;
    }

    // Create a dedicated URL for this milk batch.
    function getTraceabilityUrl() {
        const id = traceRecord?.milkIndex.id;

        if (!id) return "";

        return `${window.location.origin}/traceability/${encodeURIComponent(id)}`;
    }

    // Download the QR code as a PNG image.
    function downloadQrCode() {
        const canvas = qrCanvasRef.current;

        if (!canvas) {
            showMessage("QR code is not ready to download.", "error");
            return;
        }

        const downloadLink = document.createElement("a");

        downloadLink.href = canvas.toDataURL("image/png");
        downloadLink.download =
            `blockcheese-${traceRecord?.milkIndex.id.slice(2, 10)}-qr.png`;

        downloadLink.click();
    }

    // Copy the dedicated traceability URL.
    async function copyTraceabilityLink() {
        try {
            await navigator.clipboard.writeText(getTraceabilityUrl());

            showMessage("Traceability link copied.", "success");
        } catch {
            showMessage(
                "Unable to copy the link. You can copy it from the QR section.",
                "error"
            );
        }
    }

    async function traceBatch(
        event?: SubmitEvent<HTMLFormElement>,
        requestedId?: string
    ) {
        event?.preventDefault();

        try {
            const searchId = (requestedId || batchId).trim();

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

            // 1. Retrieve the milk record directly from Sepolia.
            const milk = await milkContract.getMilkBatch(searchId);

            if (!milk.exists) {
                throw new Error(
                    "This milk batch reference exists in the database, " +
                    "but the batch could not be found on the blockchain."
                );
            }

            // 2. Use SQLite to discover candidate cheese IDs.
            const candidateCheeses = cheeseBatches.filter(
                (cheese) =>
                    cheese.milk_batch_id.toLowerCase() ===
                    searchId.toLowerCase()
            );

            // Verify cheese records directly against Sepolia.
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

            // 3. Discover and verify shipment records.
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

                        // 4. Retrieve the retail receipt from Sepolia.
                        let retail = null;

                        try {
                            const record =
                                await retailContract.getRetailRecord(index.id);

                            if (record.received) {
                                retail = record;
                            }
                        } catch {
                            // The shipment may not have reached retail yet.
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

    // Automatically trace the batch when opening its dedicated URL.
    useEffect(() => {
        if (isLoading || routeBatchApplied.current) {
            return;
        }

        const pathParts = window.location.pathname
            .split("/")
            .filter(Boolean);

        if (
            pathParts[0] !== "traceability" ||
            !pathParts[1]
        ) {
            return;
        }

        const requestedBatchId = decodeURIComponent(pathParts[1]);

        routeBatchApplied.current = true;
        setBatchId(requestedBatchId);

        traceBatch(undefined, requestedBatchId);
    }, [isLoading, milkBatches, cheeseBatches, shipmentBatches]);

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
                        onSubmit={(event) => traceBatch(event)}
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

                    {/* QR Code */}
                    <div className="panel management-panel trace-qr-panel">
                        <div className="trace-qr-content">
                            <div>
                                <span className="eyebrow">PRODUCT QR CODE</span>

                                <h3>Share Product Traceability</h3>

                                <p>
                                    Scan this code to open the dedicated
                                    traceability page for this milk batch.
                                </p>

                                <p className="trace-qr-url">
                                    {getTraceabilityUrl()}
                                </p>

                                <div className="trace-qr-actions">
                                    <button
                                        type="button"
                                        className="submit-button"
                                        onClick={downloadQrCode}
                                    >
                                        Download QR Code
                                    </button>

                                    <button
                                        type="button"
                                        className="submit-button secondary-button"
                                        onClick={copyTraceabilityLink}
                                    >
                                        Copy Link
                                    </button>
                                </div>
                            </div>

                            <div className="trace-qr-image">
                                <QRCodeCanvas
                                    ref={qrCanvasRef}
                                    value={getTraceabilityUrl()}
                                    size={190}
                                    level="H"
                                    bgColor="#ffffff"
                                    fgColor="#241d1b"
                                />

                                <span className="trace-qr-caption">
                                    Scan to view product traceability
                                </span>
                            </div>
                        </div>

                        <p className="trace-hint">
                            This QR code links directly to this batch's
                            traceability page on the deployed BlockCheese
                            application.
                        </p>
                    </div>

                    <div className="trace-timeline">

                        {/* Farm collection */}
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
                                        {participantIdentity(
                                            traceRecord.milkIndex.farmer_company_name,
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

                        {/* Cheese production */}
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
                                                    {participantIdentity(
                                                        cheese.index.cheesemaker_company_name,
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

                        {/* Distribution */}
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
                                                    <h4>Shipment Record</h4>

                                                    <p>
                                                        <strong>Shipment ID:</strong>{" "}
                                                        {record.data.shipmentId}
                                                    </p>

                                                    <p>
                                                        <strong>Distributor:</strong>{" "}
                                                        {participantIdentity(
                                                            record.index.distributor_company_name,
                                                            record.data.distributor
                                                        )}
                                                    </p>

                                                    <p>
                                                        <strong>Retailer:</strong>{" "}
                                                        {participantIdentity(
                                                            record.index.retailer_company_name,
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

                        {/* Retail */}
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
                                    Object.entries(traceRecord.shipments).map(
                                        ([cheeseId, records]) =>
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
                                                            {participantIdentity(
                                                                shipmentBatches.find(
                                                                    (shipment) =>
                                                                        shipment.id.toLowerCase() ===
                                                                        record.index.id.toLowerCase()
                                                                )?.retailer_company_name,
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
