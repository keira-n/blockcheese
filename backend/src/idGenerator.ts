import { randomBytes } from "node:crypto";
import db from "./database.js";

export type EntityType = "milk" | "cheese" | "shipment";

export interface GeneratedId {
    id: string;
    entity_type: EntityType;
    status: "reserved" | "confirmed";
}

const ENTITY_TYPES: EntityType[] = [
    "milk",
    "cheese",
    "shipment"
];

export function isEntityType(value: string): value is EntityType {
    return ENTITY_TYPES.includes(value as EntityType);
}

export function generateId(entityType: EntityType): string {
    const insertId = db.prepare(`
        INSERT INTO generated_ids (id, entity_type, status)
        VALUES (?, ?, 'reserved')
    `);

    for (let attempt = 0; attempt < 5; attempt++) {
        const id = `0x${randomBytes(32).toString("hex")}`;

        try {
            insertId.run(id, entityType);
            return id;
        } catch (error) {
            const sqliteError = error as { code?: string };

            if (
                sqliteError.code !== "SQLITE_CONSTRAINT_PRIMARYKEY" &&
                sqliteError.code !== "SQLITE_CONSTRAINT_UNIQUE"
            ) {
                throw error;
            }
        }
    }

    throw new Error("Unable to generate a unique ID");
}

export function validateId(id: unknown): id is string {
    return (
        typeof id === "string" &&
        /^0x[a-fA-F0-9]{64}$/.test(id)
    );
}

export function getReservedId(
    id: string,
    entityType: EntityType
): GeneratedId | undefined {
    return db.prepare(`
        SELECT id, entity_type, status
        FROM generated_ids
        WHERE id = ?
        AND entity_type = ?
    `).get(id, entityType) as GeneratedId | undefined;
}

export function confirmId(
    id: string,
    entityType: EntityType
): boolean {
    const result = db.prepare(`
        UPDATE generated_ids
        SET status = 'confirmed'
        WHERE id = ?
        AND entity_type = ?
        AND status = 'reserved'
    `).run(id, entityType);

    return result.changes === 1;
}
