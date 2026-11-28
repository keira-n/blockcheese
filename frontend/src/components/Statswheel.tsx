interface StatsWheelProps {
    activeStat: string | null;
    setActiveStat: (stat: string | null) => void;
}

const stats = [
    {
        title: "Milk Batches",
        value: "0",
        description: "Registered milk batches",
        colour: "#874354",
        path: "M220 220 L220 12 A208 208 0 0 0 12 220 Z",
        x: 115,
        y: 105
    },
    {
        title: "Cheese Batches",
        value: "0",
        description: "Produced cheese batches",
        colour: "#a76550",
        path: "M220 220 L220 12 A208 208 0 0 1 428 220 Z",
        x: 325,
        y: 105
    },
    {
        title: "Shipments",
        value: "0",
        description: "Active shipments",
        colour: "#765044",
        path: "M220 220 L428 220 A208 208 0 0 1 220 428 Z",
        x: 325,
        y: 335
    },
    {
        title: "Retail Products",
        value: "0",
        description: "Products available",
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
    const selectedStat = stats.find(
        (stat) => stat.title === activeStat
    );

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
                    LIVE STATISTICS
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
                                            setActiveStat(stat.title);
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
                                Blockchain tracked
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
