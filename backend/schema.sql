PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS generated_ids (
                                             id TEXT PRIMARY KEY,
                                             entity_type TEXT NOT NULL,
                                             status TEXT NOT NULL DEFAULT 'reserved',
                                             created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS milk_batches (
                                            id TEXT PRIMARY KEY,
                                            farmer_address TEXT NOT NULL,
                                            origin TEXT NOT NULL,
                                            production_date INTEGER NOT NULL,
                                            quantity REAL NOT NULL,
                                            metadata_uri TEXT,
                                            transaction_hash TEXT,
                                            status TEXT NOT NULL DEFAULT 'pending',
                                            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cheese_batches (
                                              id TEXT PRIMARY KEY,
                                              milk_batch_id TEXT NOT NULL,
                                              cheesemaker_address TEXT NOT NULL,
                                              cheese_type TEXT NOT NULL,
                                              quantity REAL NOT NULL,
                                              transaction_hash TEXT,
                                              status TEXT NOT NULL DEFAULT 'pending',
                                              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                              FOREIGN KEY (milk_batch_id) REFERENCES milk_batches(id)
    );

CREATE TABLE IF NOT EXISTS shipments (
                                         id TEXT PRIMARY KEY,
                                         cheese_id TEXT NOT NULL,
                                         distributor_address TEXT NOT NULL,
                                         retailer_address TEXT NOT NULL,
                                         destination TEXT NOT NULL,
                                         transaction_hash TEXT,
                                         status TEXT NOT NULL DEFAULT 'pending',
                                         created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                         FOREIGN KEY (cheese_id) REFERENCES cheese_batches(id)
    );

CREATE INDEX IF NOT EXISTS idx_generated_ids_type
    ON generated_ids(entity_type, status);

CREATE INDEX IF NOT EXISTS idx_milk_batches_created
    ON milk_batches(created_at);

CREATE INDEX IF NOT EXISTS idx_cheese_batches_created
    ON cheese_batches(created_at);

CREATE INDEX IF NOT EXISTS idx_shipments_created
    ON shipments(created_at);
