import { useState } from "react";
import {
    BrowserProvider,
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

interface TraceRecord {
    milk: any;
    cheeses: any[];
}

interface ShipmentRecord {
    shipment: any;
    retail: any | null;
}

export default function Traceability({
                                         account,
                                         isSepolia
                                     }: TraceabilityProps) {
    const [batchId, setBatchId] = useState("");
    const [traceRecord, setTraceRecord] = useState<TraceRecord | null>(null);
    const [shipments, setShipments] = useState<
        Record<string, ShipmentRecord[]>
    >({});

    const [isSearching, setIsSearching] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");

    function showMessage(text: string, type: string) {
        setMessage(text);
        setMessageType(type);
    }

    function validateBytes32(value: string) {
        if (!isHexString(value, 32)) {
            throw new Error(
                "Enter a valid 32-byte hexadecimal milk batch ID."
            );
        }
    }

    async function traceBatch(event: React.SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            validateBytes32(batchId);

            if (!account) {
                throw new Error("Connect your wallet first.");
            }

            if (!isSepolia) {
                throw new Error("Please switch to the Sepolia network.");
            }

            setIsSearching(true);
            setTraceRecord(null);
            setShipments({});
            setMessage("");

            if (!window.ethereum) {
                throw new Error("Please install MetaMask.");
            }

            const provider = new BrowserProvider(window.ethereum);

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

            // 1. Retrieve the original milk batch.
            const milk = await milkContract.getMilkBatch(batchId);

            if (!milk.exists) {
                throw new Error("Milk batch not found.");
            }

            // 2. Find cheese batches registered using this milk batch.
            const cheeseFilter =
                cheeseContract.filters.CheeseRegistered(
                    null,
                    batchId
                );

            const cheeseEvents = await cheeseContract.queryFilter(
                cheeseFilter
            );

            const cheeseRecords = await Promise.all(
                cheeseEvents.map(async (event: any) => {
                    const cheeseId = event.args.cheeseId;

                    return await cheeseContract.getCheese(cheeseId);
                })
            );

            const validCheeses = cheeseRecords.filter(
                (cheese: any) => cheese.exists
            );

            // 3. Find shipments and match them to the cheese batches.
            const shipmentEvents = await distributionContract.queryFilter(
                distributionContract.filters.ShipmentRegistered()
            );

            const shipmentRecords: Record<string, ShipmentRecord[]> = {};

            for (const cheese of validCheeses) {
                const cheeseId = cheese.id;

                const matchingEvents = await Promise.all(
                    shipmentEvents.map(async (event: any) => {
                        const shipmentId = event.args.shipmentId;

                        const shipment =
                            await distributionContract.getShipment(
                                shipmentId
                            );

                        if (
                            !shipment.exists ||
                            shipment.cheeseId.toLowerCase() !==
                            cheeseId.toLowerCase()
                        ) {
                            return null;
                        }

                        let retailRecord = null;

                        try {
                            const record =
                                await retailContract.getRetailRecord(
                                    shipmentId
                                );

                            if (record.received) {
                                retailRecord = record;
                            }
                        } catch {
                            // A retail record may not exist yet.
                        }

                        return {
                            shipment,
                            retail: retailRecord
                        };
                    })
                );

                shipmentRecords[cheeseId] = matchingEvents.filter(
                    (record): record is ShipmentRecord => record !== null
                );
            }

            setTraceRecord({
                milk,
                cheeses: validCheeses
            });

            setShipments(shipmentRecords);

            showMessage(
                "Supply chain records retrieved successfully.",
                "success"
            );
        } catch (error) {
            setTraceRecord(null);
            setShipments({});

            showMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to trace this milk batch.",
                "error"
            );
        } finally {
            setIsSearching(false);
        }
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

    return (
        <section className="content">
            <div className="content-heading">
                <span className="eyebrow">SUPPLY CHAIN TRANSPARENCY</span>
                <h1>Product Traceability</h1>
                <p>
                    Follow milk batches from farm collection through
                    cheese production, distribution and retail.
                </p>
            </div>

            <div className="panel management-panel trace-search-panel">
                <div className="panel-header">
                    <div>
                        <span className="eyebrow">BATCH SEARCH</span>
                        <h3>Trace a Milk Batch</h3>
                    </div>
                </div>

                <form
                    className="management-form"
                    onSubmit={traceBatch}
                >
                    <div className="form-group">
                        <label>Milk Batch ID</label>
                        <input
                            type="text"
                            value={batchId}
                            onChange={(e) => setBatchId(e.target.value)}
                            placeholder="Enter 0x... batch ID"
                            required
                        />
                        <small>
                            Enter the original 32-byte milk batch ID.
                        </small>
                    </div>

                    <button
                        type="submit"
                        className="submit-button"
                        disabled={isSearching || !account || !isSepolia}
                    >
                        {isSearching ? "Tracing Batch..." : "Trace Product"}
                    </button>
                </form>

                {!account && (
                    <p className="trace-hint">
                        Connect your wallet to begin tracing.
                    </p>
                )}

                {account && !isSepolia && (
                    <p className="trace-hint">
                        Switch to the Sepolia network to continue.
                    </p>
                )}
            </div>

            {message && (
                <div className={`form-message ${messageType}`}>
                    {message}
                </div>
            )}

            {traceRecord && (
                <div className="trace-results">
                    <div className="trace-timeline">
                        <div className="trace-stage">
                            <div className="trace-stage-marker">
                                01
                            </div>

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
                                        {traceRecord.milk.quantityLitres.toString()}{" "}
                                        litres
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="trace-stage">
                            <div className="trace-stage-marker">
                                02
                            </div>

                            <div className="trace-stage-content">
                                <span className="eyebrow">
                                    CHEESE PRODUCTION
                                </span>
                                <h3>Cheese Batches</h3>

                                {traceRecord.cheeses.length === 0 ? (
                                    <p className="trace-empty">
                                        No cheese batches have been
                                        registered using this milk batch.
                                    </p>
                                ) : (
                                    <div className="trace-card-list">
                                        {traceRecord.cheeses.map(
                                            (cheese: any) => (
                                                <div
                                                    className="trace-item"
                                                    key={cheese.id}
                                                >
                                                    <h4>
                                                        {cheese.cheeseType}
                                                    </h4>

                                                    <p>
                                                        <strong>
                                                            Cheese ID:
                                                        </strong>{" "}
                                                        {cheese.id}
                                                    </p>

                                                    <p>
                                                        <strong>
                                                            Cheesemaker:
                                                        </strong>{" "}
                                                        {shortenAddress(
                                                            cheese.cheesemaker
                                                        )}
                                                    </p>

                                                    <p>
                                                        <strong>
                                                            Production Date:
                                                        </strong>{" "}
                                                        {formatDate(
                                                            cheese.productionDate
                                                        )}
                                                    </p>

                                                    <p>
                                                        <strong>
                                                            Quantity:
                                                        </strong>{" "}
                                                        {cheese.quantityKg.toString()}{" "}
                                                        kg
                                                    </p>

                                                    <p>
                                                        <strong>
                                                            Ageing:
                                                        </strong>{" "}
                                                        {cheese.agingCompleted
                                                            ? "Completed"
                                                            : "In progress"}
                                                    </p>

                                                    <p>
                                                        <strong>
                                                            Storage Temperature:
                                                        </strong>{" "}
                                                        {cheese.storageTemperature.toString()}
                                                    </p>

                                                    <p>
                                                        <strong>
                                                            Storage Humidity:
                                                        </strong>{" "}
                                                        {cheese.storageHumidity.toString()}
                                                    </p>
                                                </div>
                                            )
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="trace-stage">
                            <div className="trace-stage-marker">
                                03
                            </div>

                            <div className="trace-stage-content">
                                <span className="eyebrow">
                                    DISTRIBUTION
                                </span>
                                <h3>Shipment Records</h3>

                                {traceRecord.cheeses.every(
                                    (cheese: any) =>
                                        !shipments[cheese.id]?.length
                                ) ? (
                                    <p className="trace-empty">
                                        No shipments have been registered
                                        for these cheese batches.
                                    </p>
                                ) : (
                                    traceRecord.cheeses.map(
                                        (cheese: any) => (
                                            <div
                                                className="trace-card-list"
                                                key={cheese.id}
                                            >
                                                {(
                                                    shipments[cheese.id] || []
                                                ).map((record, index) => (
                                                    <div
                                                        className="trace-item"
                                                        key={`${cheese.id}-${index}`}
                                                    >
                                                        <h4>
                                                            Shipment{" "}
                                                            {index + 1}
                                                        </h4>

                                                        <p>
                                                            <strong>
                                                                Shipment ID:
                                                            </strong>{" "}
                                                            {record.shipment.shipmentId}
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Distributor:
                                                            </strong>{" "}
                                                            {shortenAddress(
                                                                record.shipment.distributor
                                                            )}
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Retailer:
                                                            </strong>{" "}
                                                            {shortenAddress(
                                                                record.shipment.retailer
                                                            )}
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Destination:
                                                            </strong>{" "}
                                                            {record.shipment.destination}
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Dispatch Date:
                                                            </strong>{" "}
                                                            {formatDate(
                                                                record.shipment.dispatchDate
                                                            )}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                        )
                                    )
                                )}
                            </div>
                        </div>

                        <div className="trace-stage">
                            <div className="trace-stage-marker">
                                04
                            </div>

                            <div className="trace-stage-content">
                                <span className="eyebrow">
                                    RETAIL
                                </span>
                                <h3>Retail Records</h3>

                                {Object.values(shipments).every(
                                    (records) =>
                                        records.every(
                                            (record) => !record.retail
                                        )
                                ) ? (
                                    <p className="trace-empty">
                                        No confirmed retail receipts
                                        have been found.
                                    </p>
                                ) : (
                                    Object.entries(shipments).map(
                                        ([cheeseId, records]) =>
                                            records
                                                .filter(
                                                    (record) =>
                                                        record.retail
                                                )
                                                .map((record, index) => (
                                                    <div
                                                        className="trace-item"
                                                        key={`${cheeseId}-retail-${index}`}
                                                    >
                                                        <h4>
                                                            Retail Receipt
                                                        </h4>

                                                        <p>
                                                            <strong>
                                                                Shipment ID:
                                                            </strong>{" "}
                                                            {record.retail.shipmentId}
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Retailer:
                                                            </strong>{" "}
                                                            {shortenAddress(
                                                                record.retail.retailer
                                                            )}
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Quantity Received:
                                                            </strong>{" "}
                                                            {record.retail.quantityReceived.toString()}
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Availability:
                                                            </strong>{" "}
                                                            {record.retail.available
                                                                ? "Available"
                                                                : "Unavailable"}
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Receipt:
                                                            </strong>{" "}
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
