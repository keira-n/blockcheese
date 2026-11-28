interface TopbarProps {
    activePage: string;
    account: string | null;
    isSepolia: boolean;
    isConnecting: boolean;
    onWalletClick: () => void;
}

function Topbar({
                    activePage,
                    account,
                    isSepolia,
                    isConnecting,
                    onWalletClick
                }: TopbarProps) {
    const shortenedAccount = account
        ? `${account.slice(0, 6)}...${account.slice(-4)}`
        : "";

    return (
        <header className="topbar">
            <div>
                <span className="breadcrumb">
                    BlockCheese / {activePage}
                </span>

                <h2>{activePage}</h2>
            </div>

            <div className="topbar-actions">
                <div className="network-badge">
                    <span className="status-dot"></span>

                    {isSepolia
                        ? "Sepolia"
                        : account
                            ? "Wrong Network"
                            : "Not Connected"}
                </div>

                {account && (
                    <span className="wallet-address">
                        {shortenedAccount}
                    </span>
                )}

                <button
                    className="wallet-button"
                    onClick={onWalletClick}
                    disabled={isConnecting}
                >
                    {isConnecting
                        ? "Connecting..."
                        : account
                            ? "Change Wallet"
                            : "Connect Wallet"}
                </button>
            </div>
        </header>
    );
}

export default Topbar;
