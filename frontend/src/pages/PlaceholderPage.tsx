
interface PlaceholderPageProps {
    activePage: string;
}

function PlaceholderPage({
                             activePage
                         }: PlaceholderPageProps) {
    return (
        <section className="content">
            <div className="content-heading">
                <span className="eyebrow">
                    BLOCKCHEESE MANAGEMENT
                </span>

                <h1>{activePage} Management</h1>

                <p>
                    Welcome to the {activePage.toLowerCase()}
                    {" "}section of BlockCheese.
                </p>
            </div>

            <div className="panel placeholder-panel">
                <div className="empty-icon">--</div>

                <h3>{activePage} Module</h3>

                <p>
                    This module will be implemented in the
                    next development phase.
                </p>
            </div>
        </section>
    );
}

export default PlaceholderPage;
