import { useEffect, useState } from "react";
import {
    Contract,
    JsonRpcProvider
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

interface StatsWheelProps {
    activeStat: string | null;
    setActiveStat: (stat: string | null) => void;
}

interface ApiResponse<T> {
    success: boolean;
    data: T[];
    message?: string;
}

interface MilkBatch {
    id: string;
}

interface CheeseBatch {
    id: string;
}

interface Shipment {
    id: string;
}

interface Stat {
    title: string;
    value: string;
    description: string;
    colour: string;
    path: string;
    x: number;
    y: number;
}

const API_BASE_URL = "https://blockcheese-api.blockcheese.workers.dev";

const SEPOLIA_RPC_URL =
    "https://ethereum-sepolia-rpc.publicnode.com";

const initialStats: Stat[] = [
    {
        title: "Milk Batches",
        value: "—",
        description: "Registered milk batches",
        colour: "#874354",
        path: "M220 220 L220 12 A208 208 0 0 0 12 220 Z",
        x: 115,
        y: 105
    },
    {
        title: "Cheese Batches",
        value: "—",
        description: "Produced cheese batches",
        colour: "#a76550",
        path: "M220 220 L220 12 A208 208 0 0 1 428 220 Z",
        x: 325,
        y: 105
    },
    {
        title: "Shipments",
        value: "—",
        description: "Registered shipments",
        colour: "#765044",
        path: "M220 220 L428 220 A208 208 0 0 1 220 428 Z",
        x: 325,
        y: 335
    },
    {
        title: "Retail Products",
        value: "—",
        description: "Received and available products",
        colour: "#a1844f",
        path: "M220 220 L220 428 A208 208 0 0 1 12 220 Z",
        x: 115,
        y: 335
    }
];

function StatsWheel({
                        activeStat,
                        setActiveStat
                    }: StatsWheelProps) {
    const [stats, setStats] = useState<Stat[]>(initialStats);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);

    const selectedStat = stats.find(
        (stat) => stat.title === activeStat
    );

    useEffect(() => {
        let cancelled = false;

        async function fetchRecords<T>(endpoint: string): Promise<T[]> {
            const response = await fetch(
                `${API_BASE_URL}${endpoint}`
            );

            const result: ApiResponse<T> = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || `Unable to load ${endpoint}`
                );
            }

            return result.data || [];
        }

        async function countExistingRecords(
            contract: Contract,
            records: { id: string }[],
            method: string
        ): Promise<number> {
            const results = await Promise.allSettled(
                records.map(async (record) => {
                    const result = await contract[method](record.id);
                    return Boolean(result.exists);
                })
            );

            return results.filter(
                (result) =>
                    result.status === "fulfilled" && result.value
            ).length;
        }

        async function loadStatistics() {
            try {
                setIsLoading(true);
                setLoadError(false);

                const [
                    milkBatches,
                    cheeseBatches,
                    shipments
                ] = await Promise.all([
                    fetchRecords<MilkBatch>("/api/milk-batches"),
                    fetchRecords<CheeseBatch>("/api/cheese-batches"),
                    fetchRecords<Shipment>("/api/shipments")
                ]);

                const provider = new JsonRpcProvider(SEPOLIA_RPC_URL);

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

                // Count records that actually exist on Sepolia.
                const [
                    milkCount,
                    cheeseCount,
                    shipmentCount
                ] = await Promise.all([
                    countExistingRecords(
                        milkContract,
                        milkBatches,
                        "getMilkBatch"
                    ),
                    countExistingRecords(
                        cheeseContract,
                        cheeseBatches,
                        "getCheese"
                    ),
                    countExistingRecords(
                        distributionContract,
                        shipments,
                        "getShipment"
                    )
                ]);

                // Count retail records that have been received
                // and are currently marked as available.
                const retailResults = await Promise.allSettled(
                    shipments.map(async (shipment) => {
                        const record =
                            await retailContract.getRetailRecord(
                                shipment.id
                            );

                        return Boolean(
                            record.received && record.available
                        );
                    })
                );

                const retailCount = retailResults.filter(
                    (result) =>
                        result.status === "fulfilled" && result.value
                ).length;

                if (cancelled) return;

                setStats([
                    {
                        ...initialStats[0],
                        value: milkCount.toString()
                    },
                    {
                        ...initialStats[1],
                        value: cheeseCount.toString()
                    },
                    {
                        ...initialStats[2],
                        value: shipmentCount.toString()
                    },
                    {
                        ...initialStats[3],
                        value: retailCount.toString()
                    }
                ]);
            } catch (error) {
                console.error(
                    "Unable to load supply chain statistics:",
                    error
                );

                if (cancelled) return;

                setLoadError(true);

                setStats(
                    initialStats.map((stat) => ({
                        ...stat,
                        value: "—"
                    }))
                );
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        }

        loadStatistics();

        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <section className="stats-section">
            <div className="section-heading">
                <div>
                    <span className="eyebrow">
                        THE SUPPLY CHAIN
                    </span>

                    <h2>Production Overview</h2>
                </div>

                <span className="section-caption">
                    {isLoading
                        ? "LOADING STATISTICS"
                        : loadError
                            ? "DATA UNAVAILABLE"
                            : "LIVE STATISTICS"}
                </span>
            </div>

            <div
                className="stats-wheel-layout"
                onMouseLeave={() => setActiveStat(null)}
            >
                <div className="stats-wheel">
                    <svg
                        viewBox="0 0 440 440"
                        className="stats-chart"
                        role="group"
                        aria-label="Supply chain statistics"
                    >
                        {stats.map((stat) => (
                            <g key={stat.title}>
                                <path
                                    d={stat.path}
                                    fill={stat.colour}
                                    stroke="#241d1b"
                                    strokeWidth="4"
                                    className={
                                        activeStat === stat.title
                                            ? "stat-segment selected"
                                            : "stat-segment"
                                    }
                                    role="button"
                                    tabIndex={0}
                                    aria-label={`${stat.title}: ${stat.value}`}
                                    onMouseEnter={() =>
                                        setActiveStat(stat.title)
                                    }
                                    onFocus={() =>
                                        setActiveStat(stat.title)
                                    }
                                    onClick={() =>
                                        setActiveStat(
                                            activeStat === stat.title
                                                ? null
                                                : stat.title
                                        )
                                    }
                                    onKeyDown={(event) => {
                                        if (
                                            event.key === "Enter" ||
                                            event.key === " "
                                        ) {
                                            event.preventDefault();

                                            setActiveStat(
                                                activeStat === stat.title
                                                    ? null
                                                    : stat.title
                                            );
                                        }
                                    }}
                                />

                                <g className="stat-label">
                                    <text
                                        x={stat.x}
                                        y={stat.y + 5}
                                        className="stat-title"
                                        transform={`rotate(${
                                            stat.title === "Milk Batches" ? -45 :
                                                stat.title === "Cheese Batches" ? 45 :
                                                    stat.title === "Shipments" ? -45 :
                                                        45
                                        }, ${stat.x}, ${stat.y + 5})`}
                                    >
                                        {stat.title}
                                    </text>
                                </g>
                            </g>
                        ))}

                        <circle
                            cx="220"
                            cy="220"
                            r="105"
                            className="stats-centre"
                        />

                        <text
                            x="220"
                            y="213"
                            className="centre-title"
                        >
                            BLOCK
                        </text>

                        <text
                            x="220"
                            y="238"
                            className="centre-title"
                        >
                            CHEESE
                        </text>
                    </svg>
                </div>

                <div
                    className={`stat-popup ${
                        selectedStat ? "visible" : ""
                    }`}
                    aria-live="polite"
                >
                    {selectedStat ? (
                        <>
                            <span className="popup-eyebrow">
                                SUPPLY CHAIN DATA
                            </span>

                            <h3>{selectedStat.title}</h3>

                            <strong className="popup-value">
                                {selectedStat.value}
                            </strong>

                            <p>{selectedStat.description}</p>

                            <div className="popup-footer">
                                <span className="status-dot"></span>
                                {loadError
                                    ? "Data unavailable"
                                    : isLoading
                                        ? "Verifying blockchain records"
                                        : "Verified against Sepolia"}
                            </div>
                        </>
                    ) : (
                        <div className="popup-placeholder">
                            <span className="popup-mark">BC</span>

                            <h3>Explore the Overview</h3>

                            <p>
                                Hover over a section of the circle to
                                explore its statistics.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}

export default StatsWheel;
