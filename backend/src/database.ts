import Database from "better-sqlite3";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);

const databaseDirectory = path.resolve(currentDirectory, "../database");

mkdirSync(databaseDirectory, { recursive: true });

const databasePath = path.join(databaseDirectory, "blockcheese.db");

const db = new Database(databasePath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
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
`);

console.log("BlockCheese SQLite database initialised.");

export default db;
