-- Companies
CREATE TABLE IF NOT EXISTS companies (
                                         id INTEGER PRIMARY KEY AUTOINCREMENT,
                                         name TEXT NOT NULL,
                                         created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Wallets: multiple wallets can belong to one company,
-- Each wallet can belong to only one company
CREATE TABLE IF NOT EXISTS wallets (
                                       address TEXT PRIMARY KEY,
                                       company_id INTEGER NOT NULL,
                                       created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                       FOREIGN KEY (company_id) REFERENCES companies(id)
);

CREATE INDEX IF NOT EXISTS idx_wallets_company
    ON wallets(company_id);

-- Preserve company identity at the time of each operation,
-- Existing records will initially have NULL company information

ALTER TABLE milk_batches
    ADD COLUMN farmer_company_id INTEGER;

ALTER TABLE milk_batches
    ADD COLUMN farmer_company_name TEXT;

ALTER TABLE cheese_batches
    ADD COLUMN cheesemaker_company_id INTEGER;

ALTER TABLE cheese_batches
    ADD COLUMN cheesemaker_company_name TEXT;

ALTER TABLE shipments
    ADD COLUMN distributor_company_id INTEGER;

ALTER TABLE shipments
    ADD COLUMN distributor_company_name TEXT;

ALTER TABLE shipments
    ADD COLUMN retailer_company_id INTEGER;

ALTER TABLE shipments
    ADD COLUMN retailer_company_name TEXT;
