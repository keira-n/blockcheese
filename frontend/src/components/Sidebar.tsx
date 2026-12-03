interface SidebarProps {
    activePage: string;
    setActivePage: (page: string) => void;
    isSepolia: boolean;
    isAdmin: boolean;
}

const pages = [
    "Dashboard",
    "Company Profile",
    "Farmer",
    "Cheesemaker",
    "Distributor",
    "Retailer",
    "Traceability",
];

const navigationIcons: Record<string, string> = {
    Dashboard: "",
    "Company Profile": "",
    Farmer: "",
    Cheesemaker: "",
    Distributor: "",
    Retailer: "",
    Traceability: "",
};

function Sidebar({
                     activePage,
                     setActivePage,
                     isSepolia,
                     isAdmin
                 }: SidebarProps) {
    return (
        <aside className="sidebar">
            <div className="brand">
                <div className="brand-icon">BC</div>

                <div>
                    <h2>BlockCheese</h2>
                    <p>Supply Chain Management</p>
                </div>
            </div>

            <div className="nav-section">
                <span className="nav-label">MAIN MENU</span>

                <nav>
                    {pages.map((page) => (
                        <button
                            key={page}
                            className={activePage === page ? "active" : ""}
                            onClick={() => setActivePage(page)}
                        >
                            <span className="nav-icon">
                                {navigationIcons[page]}
                            </span>

                            {page}
                        </button>
                    ))}
                </nav>
            </div>

            <div className="sidebar-bottom">
                {isAdmin && (
                    <button
                        className={`admin-nav-button ${
                            activePage === "Admin" ? "active" : ""
                        }`}
                        onClick={() => setActivePage("Admin")}
                    >
                        <span className="nav-icon"></span>
                        Admin
                    </button>
                )}

                <div className="sidebar-footer">
                    <div className="network-status">
                        <span className="status-dot"></span>

                        <div>
                            <strong>
                                {isSepolia
                                    ? "Sepolia Testnet"
                                    : "Network Status"}
                            </strong>

                            <small>
                                {isSepolia
                                    ? "Ethereum Network"
                                    : "Check wallet network"}
                            </small>
                        </div>
                    </div>

                    <p>github.com/keira-n</p>
                </div>
            </div>
        </aside>
    );
}

export default Sidebar;
