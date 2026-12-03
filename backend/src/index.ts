export interface Env {
    DB: D1Database;
    CORS_ORIGIN?: string;
}

type EntityType = "milk" | "cheese" | "shipment";

interface MilkBatchRequest {
    id: string;
    farmerAddress: string;
    origin: string;
    productionDate: number;
    quantity: number;
    metadataUri?: string;
    transactionHash?: string;
}

interface CheeseBatchRequest {
    id: string;
    milkBatchId: string;
    cheesemakerAddress: string;
    cheeseType: string;
    quantity: number;
    transactionHash?: string;
}

interface ShipmentRequest {
    id: string;
    cheeseId: string;
    distributorAddress: string;
    retailerAddress: string;
    destination: string;
    transactionHash?: string;
}

function json(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json"
        }
    });
}

function isValidId(id: unknown): id is string {
    return (
        typeof id === "string" &&
        /^0x[a-fA-F0-9]{64}$/.test(id)
    );
}

function isEntityType(value: string): value is EntityType {
    return ["milk", "cheese", "shipment"].includes(value);
}

function generateRandomId(): string {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);

    return `0x${Array.from(bytes)
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("")}`;
}

async function generateId(
    db: D1Database,
    entityType: EntityType
): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
        const id = generateRandomId();

        try {
            await db.prepare(`
                INSERT INTO generated_ids (id, entity_type, status)
                VALUES (?, ?, 'reserved')
            `).bind(id, entityType).run();

            return id;
        } catch {
            // Retry if the generated ID already exists.
        }
    }

    throw new Error("Unable to generate a unique ID");
}

async function getReservedId(
    db: D1Database,
    id: string,
    entityType: EntityType
): Promise<boolean> {
    const result = await db.prepare(`
        SELECT id
        FROM generated_ids
        WHERE id = ?
        AND entity_type = ?
        AND status = 'reserved'
    `).bind(id, entityType).first();

    return result !== null;
}

function getCorsHeaders(origin: string): HeadersInit {
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Vary": "Origin"
    };
}

async function handleRequest(
    request: Request,
    env: Env
): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === "OPTIONS") {
        return new Response(null, {
            status: 204
        });
    }

    try {
        // Health endpoints
        if (method === "GET" && path === "/") {
            return json({
                name: "BlockCheese API",
                status: "running"
            });
        }

        if (method === "GET" && path === "/api/health") {
            return json({
                success: true,
                message: "BlockCheese backend is running"
            });
        }

        // ID generation
        if (
            method === "POST" &&
            path.startsWith("/api/ids/")
        ) {
            const entityType = path
                .replace("/api/ids/", "")
                .toLowerCase();

            if (!isEntityType(entityType)) {
                return json({
                    success: false,
                    message: "Invalid ID type"
                }, 400);
            }

            const id = await generateId(env.DB, entityType);

            return json({
                success: true,
                id,
                entityType,
                status: "reserved"
            }, 201);
        }

        // Milk batches
        if (path === "/api/milk-batches" && method === "GET") {
            const batches = await env.DB.prepare(`
                SELECT *
                FROM milk_batches
                ORDER BY created_at DESC
            `).all();

            return json({
                success: true,
                data: batches.results
            });
        }

        if (
            path.startsWith("/api/milk-batches/") &&
            method === "GET"
        ) {
            const id = path.split("/").pop()!;

            const batch = await env.DB.prepare(`
                SELECT *
                FROM milk_batches
                WHERE id = ?
            `).bind(id).first();

            if (!batch) {
                return json({
                    success: false,
                    message: "Milk batch not found"
                }, 404);
            }

            return json({
                success: true,
                data: batch
            });
        }

        if (path === "/api/milk-batches" && method === "POST") {
            const body = await request.json() as MilkBatchRequest;

            const {
                id,
                farmerAddress,
                origin,
                productionDate,
                quantity,
                metadataUri,
                transactionHash
            } = body;

            if (
                !isValidId(id) ||
                typeof farmerAddress !== "string" ||
                !farmerAddress.trim() ||
                typeof origin !== "string" ||
                !origin.trim() ||
                !Number.isSafeInteger(productionDate) ||
                !Number.isFinite(quantity) ||
                quantity <= 0
            ) {
                return json({
                    success: false,
                    message: "Missing or invalid milk batch information"
                }, 400);
            }

            if (!await getReservedId(env.DB, id, "milk")) {
                return json({
                    success: false,
                    message: "Milk batch ID is not available"
                }, 400);
            }

            const results = await env.DB.batch([
                env.DB.prepare(`
                    UPDATE generated_ids
                    SET status = 'confirmed'
                    WHERE id = ?
                    AND entity_type = 'milk'
                    AND status = 'reserved'
                `).bind(id),

                env.DB.prepare(`
                    INSERT INTO milk_batches (
                        id,
                        farmer_address,
                        origin,
                        production_date,
                        quantity,
                        metadata_uri,
                        transaction_hash,
                        status
                    )
                    SELECT ?, ?, ?, ?, ?, ?, ?, 'confirmed'
                    WHERE EXISTS (
                        SELECT 1 FROM generated_ids
                        WHERE id = ?
                        AND entity_type = 'milk'
                        AND status = 'confirmed'
                    )
                `).bind(
                    id,
                    farmerAddress.trim(),
                    origin.trim(),
                    productionDate,
                    quantity,
                    metadataUri || null,
                    transactionHash || null,
                    id
                )
            ]);

            if (results[1].meta.changes !== 1) {
                return json({
                    success: false,
                    message: "Milk batch ID is not available"
                }, 400);
            }

            return json({
                success: true,
                message: "Milk batch saved successfully",
                data: {
                    id,
                    status: "confirmed"
                }
            }, 201);
        }

        // Cheese batches
        if (path === "/api/cheese-batches" && method === "GET") {
            const batches = await env.DB.prepare(`
                SELECT
                    cheese_batches.*,
                    milk_batches.origin AS milk_origin,
                    milk_batches.farmer_address
                FROM cheese_batches
                LEFT JOIN milk_batches
                    ON cheese_batches.milk_batch_id = milk_batches.id
                ORDER BY cheese_batches.created_at DESC
            `).all();

            return json({
                success: true,
                data: batches.results
            });
        }

        if (
            path.startsWith("/api/cheese-batches/") &&
            method === "GET"
        ) {
            const id = path.split("/").pop()!;

            const batch = await env.DB.prepare(`
                SELECT *
                FROM cheese_batches
                WHERE id = ?
            `).bind(id).first();

            if (!batch) {
                return json({
                    success: false,
                    message: "Cheese batch not found"
                }, 404);
            }

            return json({
                success: true,
                data: batch
            });
        }

        if (path === "/api/cheese-batches" && method === "POST") {
            const body = await request.json() as CheeseBatchRequest;

            const {
                id,
                milkBatchId,
                cheesemakerAddress,
                cheeseType,
                quantity,
                transactionHash
            } = body;

            if (
                !isValidId(id) ||
                !isValidId(milkBatchId) ||
                typeof cheesemakerAddress !== "string" ||
                !cheesemakerAddress.trim() ||
                typeof cheeseType !== "string" ||
                !cheeseType.trim() ||
                !Number.isFinite(quantity) ||
                quantity <= 0
            ) {
                return json({
                    success: false,
                    message: "Missing or invalid cheese batch information"
                }, 400);
            }

            if (!await getReservedId(env.DB, id, "cheese")) {
                return json({
                    success: false,
                    message: "Cheese batch ID is not available"
                }, 400);
            }

            const milkBatch = await env.DB.prepare(`
                SELECT id
                FROM milk_batches
                WHERE id = ?
            `).bind(milkBatchId).first();

            if (!milkBatch) {
                return json({
                    success: false,
                    message: "Referenced milk batch does not exist in the database"
                }, 404);
            }

            const results = await env.DB.batch([
                env.DB.prepare(`
                    UPDATE generated_ids
                    SET status = 'confirmed'
                    WHERE id = ?
                    AND entity_type = 'cheese'
                    AND status = 'reserved'
                `).bind(id),

                env.DB.prepare(`
                    INSERT INTO cheese_batches (
                        id,
                        milk_batch_id,
                        cheesemaker_address,
                        cheese_type,
                        quantity,
                        transaction_hash,
                        status
                    )
                    SELECT ?, ?, ?, ?, ?, ?, 'confirmed'
                    WHERE EXISTS (
                        SELECT 1 FROM generated_ids
                        WHERE id = ?
                        AND entity_type = 'cheese'
                        AND status = 'confirmed'
                    )
                `).bind(
                    id,
                    milkBatchId,
                    cheesemakerAddress.trim(),
                    cheeseType.trim(),
                    quantity,
                    transactionHash || null,
                    id
                )
            ]);

            if (results[1].meta.changes !== 1) {
                return json({
                    success: false,
                    message: "Cheese batch ID is not available"
                }, 400);
            }

            return json({
                success: true,
                message: "Cheese batch saved successfully",
                data: {
                    id,
                    status: "confirmed"
                }
            }, 201);
        }

        // Shipments
        if (path === "/api/shipments" && method === "GET") {
            const shipments = await env.DB.prepare(`
                SELECT
                    shipments.*,
                    cheese_batches.cheese_type,
                    cheese_batches.milk_batch_id
                FROM shipments
                LEFT JOIN cheese_batches
                    ON shipments.cheese_id = cheese_batches.id
                ORDER BY shipments.created_at DESC
            `).all();

            return json({
                success: true,
                data: shipments.results
            });
        }

        if (
            path.startsWith("/api/shipments/") &&
            method === "GET"
        ) {
            const id = path.split("/").pop()!;

            const shipment = await env.DB.prepare(`
                SELECT *
                FROM shipments
                WHERE id = ?
            `).bind(id).first();

            if (!shipment) {
                return json({
                    success: false,
                    message: "Shipment not found"
                }, 404);
            }

            return json({
                success: true,
                data: shipment
            });
        }

        if (path === "/api/shipments" && method === "POST") {
            const body = await request.json() as ShipmentRequest;

            const {
                id,
                cheeseId,
                distributorAddress,
                retailerAddress,
                destination,
                transactionHash
            } = body;

            if (
                !isValidId(id) ||
                !isValidId(cheeseId) ||
                typeof distributorAddress !== "string" ||
                !distributorAddress.trim() ||
                typeof retailerAddress !== "string" ||
                !retailerAddress.trim() ||
                typeof destination !== "string" ||
                !destination.trim()
            ) {
                return json({
                    success: false,
                    message: "Missing or invalid shipment information"
                }, 400);
            }

            if (!await getReservedId(env.DB, id, "shipment")) {
                return json({
                    success: false,
                    message: "Shipment ID is not available"
                }, 400);
            }

            const cheeseBatch = await env.DB.prepare(`
                SELECT id
                FROM cheese_batches
                WHERE id = ?
            `).bind(cheeseId).first();

            if (!cheeseBatch) {
                return json({
                    success: false,
                    message: "Referenced cheese batch does not exist in the database"
                }, 404);
            }

            const results = await env.DB.batch([
                env.DB.prepare(`
                    UPDATE generated_ids
                    SET status = 'confirmed'
                    WHERE id = ?
                    AND entity_type = 'shipment'
                    AND status = 'reserved'
                `).bind(id),

                env.DB.prepare(`
                    INSERT INTO shipments (
                        id,
                        cheese_id,
                        distributor_address,
                        retailer_address,
                        destination,
                        transaction_hash,
                        status
                    )
                    SELECT ?, ?, ?, ?, ?, ?, 'confirmed'
                    WHERE EXISTS (
                        SELECT 1 FROM generated_ids
                        WHERE id = ?
                        AND entity_type = 'shipment'
                        AND status = 'confirmed'
                    )
                `).bind(
                    id,
                    cheeseId,
                    distributorAddress.trim(),
                    retailerAddress.trim(),
                    destination.trim(),
                    transactionHash || null,
                    id
                )
            ]);

            if (results[1].meta.changes !== 1) {
                return json({
                    success: false,
                    message: "Shipment ID is not available"
                }, 400);
            }

            return json({
                success: true,
                message: "Shipment saved successfully",
                data: {
                    id,
                    status: "confirmed"
                }
            }, 201);
        }

        return json({
            success: false,
            message: "API endpoint not found"
        }, 404);

    } catch (error) {
        console.error("Unexpected API error:", error);

        return json({
            success: false,
            message: "An unexpected server error occurred"
        }, 500);
    }
}

export default {
    async fetch(
        request: Request,
        env: Env
    ): Promise<Response> {
        const configuredOrigins = (env.CORS_ORIGIN || "*")
            .split(",")
            .map(origin => origin.trim())
            .filter(Boolean);

        const requestOrigin = request.headers.get("Origin");

        const allowedOrigin =
            configuredOrigins.includes("*")
                ? "*"
                : requestOrigin &&
                configuredOrigins.includes(requestOrigin)
                    ? requestOrigin
                    : "";

        if (!allowedOrigin) {
            return json({
                success: false,
                message: "Origin not allowed"
            }, 403);
        }

        // Handle the CORS preflight request.
        if (request.method === "OPTIONS") {
            return new Response(null, {
                status: 204,
                headers: getCorsHeaders(allowedOrigin)
            });
        }

        const response = await handleRequest(request, env);
        const headers = new Headers(response.headers);

        for (const [key, value] of Object.entries(
            getCorsHeaders(allowedOrigin)
        )) {
            headers.set(key, value);
        }

        return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });
    }
};