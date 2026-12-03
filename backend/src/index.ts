import { verifyMessage } from "ethers";

export interface Env {
    DB: D1Database;
    CORS_ORIGIN?: string;
}

type EntityType = "milk" | "cheese" | "shipment";

interface CompanyRequest {
    name: string;
}

interface WalletChallengeRequest {
    address: string;
    companyId: number;
}

interface WalletRequest {
    address: string;
    companyId: number;
    nonce: string;
    signature: string;
}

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

function isValidAddress(address: unknown): address is string {
    return (
        typeof address === "string" &&
        /^0x[a-fA-F0-9]{40}$/.test(address.trim())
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

        // Companies
        if (path === "/api/companies" && method === "POST") {
            const body = await request.json() as CompanyRequest;
            const name = body.name?.trim();

            if (
                typeof name !== "string" ||
                !name ||
                name.length > 150
            ) {
                return json({
                    success: false,
                    message: "A valid company name is required (maximum 150 characters)"
                }, 400);
            }

            const company = await env.DB.prepare(`
                INSERT INTO companies (name)
                VALUES (?)
                    RETURNING id, name, created_at
            `).bind(name).first();

            return json({
                success: true,
                message: "Company created successfully",
                data: company
            }, 201);
        }

        if (
            path.startsWith("/api/companies/") &&
            method === "GET"
        ) {
            const id = Number(path.split("/").pop());

            if (!Number.isSafeInteger(id) || id <= 0) {
                return json({
                    success: false,
                    message: "Invalid company ID"
                }, 400);
            }

            const company = await env.DB.prepare(`
                SELECT
                    companies.id,
                    companies.name,
                    companies.created_at,
                    COUNT(wallets.address) AS wallet_count
                FROM companies
                         LEFT JOIN wallets
                                   ON wallets.company_id = companies.id
                WHERE companies.id = ?
                GROUP BY companies.id
            `).bind(id).first();

            if (!company) {
                return json({
                    success: false,
                    message: "Company not found"
                }, 404);
            }

            return json({
                success: true,
                data: company
            });
        }

        // Wallet-to-company association challenge
        if (
            path === "/api/wallet-link-challenges" &&
            method === "POST"
        ) {
            const body = await request.json() as WalletChallengeRequest;
            const address = typeof body.address === "string"
                ? body.address.trim().toLowerCase()
                : "";
            const companyId = body.companyId;

            if (
                !isValidAddress(address) ||
                !Number.isSafeInteger(companyId) ||
                companyId <= 0
            ) {
                return json({
                    success: false,
                    message: "A valid wallet address and company ID are required"
                }, 400);
            }

            const company = await env.DB.prepare(`
                SELECT id
                FROM companies
                WHERE id = ?
            `).bind(companyId).first();

            if (!company) {
                return json({
                    success: false,
                    message: "Company not found"
                }, 404);
            }

            const nonce = generateRandomId();
            const issuedAt = Math.floor(Date.now() / 1000);
            const expiresAt = issuedAt + 300;

            const message = [
                "BlockCheese wallet-link authorisation",
                "",
                "Sign this message to prove that you control this wallet.",
                "This does not send a transaction or cost gas.",
                "",
                "Domain: blockcheese.pages.dev",
                `Address: ${address}`,
                `Company ID: ${companyId}`,
                `Chain ID: 11155111`,
                `Nonce: ${nonce}`,
                `Issued At: ${new Date(issuedAt * 1000).toISOString()}`,
                `Expiration Time: ${new Date(expiresAt * 1000).toISOString()}`
            ].join("\n");

            await env.DB.prepare(`
                INSERT INTO wallet_link_challenges (
                    nonce,
                    address,
                    company_id,
                    message,
                    expires_at
                )
                VALUES (?, ?, ?, ?, ?)
            `).bind(
                nonce,
                address,
                companyId,
                message,
                expiresAt
            ).run();

            return json({
                success: true,
                message: "Wallet-link challenge created",
                data: {
                    nonce,
                    message,
                    expiresAt
                }
            }, 201);
        }

        // Verify the wallet signature before creating the association.
        if (path === "/api/wallets" && method === "POST") {
            const body = await request.json() as WalletRequest;
            const address = typeof body.address === "string"
                ? body.address.trim().toLowerCase()
                : "";
            const companyId = body.companyId;
            const nonce = body.nonce;
            const signature = body.signature;

            if (
                !isValidAddress(address) ||
                !Number.isSafeInteger(companyId) ||
                companyId <= 0 ||
                typeof nonce !== "string" ||
                !/^0x[a-fA-F0-9]{64}$/.test(nonce) ||
                typeof signature !== "string" ||
                !/^0x[a-fA-F0-9]+$/.test(signature)
            ) {
                return json({
                    success: false,
                    message: "Valid wallet, company, challenge nonce and signature are required"
                }, 400);
            }

            const challenge = await env.DB.prepare(`
                SELECT
                    nonce,
                    address,
                    company_id,
                    message,
                    expires_at,
                    consumed_at
                FROM wallet_link_challenges
                WHERE nonce = ?
            `).bind(nonce).first<{
                nonce: string;
                address: string;
                company_id: number;
                message: string;
                expires_at: number;
                consumed_at: string | null;
            }>();

            if (
                !challenge ||
                challenge.address !== address ||
                challenge.company_id !== companyId ||
                challenge.consumed_at !== null ||
                challenge.expires_at <= Math.floor(Date.now() / 1000)
            ) {
                return json({
                    success: false,
                    message: "Wallet-link challenge is invalid, expired or already used"
                }, 400);
            }

            let recoveredAddress: string;

            try {
                recoveredAddress = verifyMessage(
                    challenge.message,
                    signature
                ).toLowerCase();
            } catch {
                return json({
                    success: false,
                    message: "Wallet signature could not be verified"
                }, 400);
            }

            if (recoveredAddress !== address) {
                return json({
                    success: false,
                    message: "The signature does not belong to the submitted wallet"
                }, 401);
            }

            const existingWallet = await env.DB.prepare(`
                SELECT address, company_id
                FROM wallets
                WHERE address = ?
            `).bind(address).first<{
                address: string;
                company_id: number;
            }>();

            if (existingWallet) {
                if (existingWallet.company_id === companyId) {
                    return json({
                        success: true,
                        message: "Wallet is already linked to this company",
                        data: existingWallet
                    });
                }

                return json({
                    success: false,
                    message: "This wallet is already linked to another company"
                }, 409);
            }

            // D1 executes this batch transactionally.
            // The wallet is inserted only if the challenge is still valid.
            // The challenge is then marked as consumed to prevent replay.
            const results = await env.DB.batch([
                env.DB.prepare(`
                    INSERT INTO wallets (address, company_id)
                    SELECT ?, ?
                    WHERE EXISTS (
                        SELECT 1
                        FROM wallet_link_challenges
                        WHERE nonce = ?
                        AND address = ?
                        AND company_id = ?
                        AND consumed_at IS NULL
                        AND expires_at > unixepoch()
                    )
                    AND NOT EXISTS (
                        SELECT 1
                        FROM wallets
                        WHERE address = ?
                    )
                `).bind(
                    address,
                    companyId,
                    nonce,
                    address,
                    companyId,
                    address
                ),

                env.DB.prepare(`
                    UPDATE wallet_link_challenges
                    SET consumed_at = CURRENT_TIMESTAMP
                    WHERE nonce = ?
                    AND address = ?
                    AND company_id = ?
                    AND consumed_at IS NULL
                    AND EXISTS (
                        SELECT 1
                        FROM wallets
                        WHERE address = ?
                        AND company_id = ?
                    )
                `).bind(
                    nonce,
                    address,
                    companyId,
                    address,
                    companyId
                )
            ]);

            if (results[0].meta.changes !== 1) {
                return json({
                    success: false,
                    message: "Wallet-link challenge is invalid, expired or already used, or the wallet is already linked"
                }, 409);
            }

            if (results[1].meta.changes !== 1) {
                return json({
                    success: false,
                    message: "The wallet was linked but the challenge could not be consumed"
                }, 500);
            }

            const wallet = await env.DB.prepare(`
                SELECT
                    wallets.address,
                    wallets.company_id,
                    wallets.created_at,
                    companies.name AS company_name
                FROM wallets
                INNER JOIN companies
                    ON companies.id = wallets.company_id
                WHERE wallets.address = ?
            `).bind(address).first();

            return json({
                success: true,
                message: "Wallet ownership verified and linked to company successfully",
                data: wallet
            }, 201);
        }

        if (
            path.startsWith("/api/wallets/") &&
            method === "GET"
        ) {
            const address = decodeURIComponent(
                path.split("/").pop()!
            ).trim().toLowerCase();

            if (!isValidAddress(address)) {
                return json({
                    success: false,
                    message: "Invalid wallet address"
                }, 400);
            }

            const wallet = await env.DB.prepare(`
                SELECT
                    wallets.address,
                    wallets.company_id,
                    wallets.created_at AS wallet_created_at,
                    companies.name AS company_name,
                    companies.created_at AS company_created_at
                FROM wallets
                         INNER JOIN companies
                                    ON companies.id = wallets.company_id
                WHERE wallets.address = ?
            `).bind(address).first();

            if (!wallet) {
                return json({
                    success: false,
                    message: "Wallet is not linked to a company"
                }, 404);
            }

            return json({
                success: true,
                data: wallet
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
                !isValidAddress(farmerAddress) ||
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
                        status,
                        farmer_company_id,
                        farmer_company_name
                    )
                    SELECT
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        'confirmed',
                        (
                            SELECT companies.id
                            FROM wallets
                                     INNER JOIN companies
                                                ON companies.id = wallets.company_id
                            WHERE wallets.address = ?
                        ),
                        (
                            SELECT companies.name
                            FROM wallets
                                     INNER JOIN companies
                                                ON companies.id = wallets.company_id
                            WHERE wallets.address = ?
                        )
                        WHERE EXISTS (
                        SELECT 1 FROM generated_ids
                        WHERE id = ?
                        AND entity_type = 'milk'
                        AND status = 'confirmed'
                    )
                `).bind(
                    id,
                    farmerAddress.trim().toLowerCase(),
                    origin.trim(),
                    productionDate,
                    quantity,
                    metadataUri || null,
                    transactionHash || null,
                    farmerAddress.trim().toLowerCase(),
                    farmerAddress.trim().toLowerCase(),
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
                    milk_batches.farmer_address,
                    milk_batches.farmer_company_id,
                    milk_batches.farmer_company_name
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
                SELECT
                    cheese_batches.*,
                    milk_batches.origin AS milk_origin,
                    milk_batches.farmer_address,
                    milk_batches.farmer_company_id,
                    milk_batches.farmer_company_name
                FROM cheese_batches
                         LEFT JOIN milk_batches
                                   ON cheese_batches.milk_batch_id = milk_batches.id
                WHERE cheese_batches.id = ?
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
                !isValidAddress(cheesemakerAddress) ||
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
                        status,
                        cheesemaker_company_id,
                        cheesemaker_company_name
                    )
                    SELECT
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        'confirmed',
                        (
                            SELECT companies.id
                            FROM wallets
                                     INNER JOIN companies
                                                ON companies.id = wallets.company_id
                            WHERE wallets.address = ?
                        ),
                        (
                            SELECT companies.name
                            FROM wallets
                                     INNER JOIN companies
                                                ON companies.id = wallets.company_id
                            WHERE wallets.address = ?
                        )
                        WHERE EXISTS (
                        SELECT 1 FROM generated_ids
                        WHERE id = ?
                        AND entity_type = 'cheese'
                        AND status = 'confirmed'
                    )
                `).bind(
                    id,
                    milkBatchId,
                    cheesemakerAddress.trim().toLowerCase(),
                    cheeseType.trim(),
                    quantity,
                    transactionHash || null,
                    cheesemakerAddress.trim().toLowerCase(),
                    cheesemakerAddress.trim().toLowerCase(),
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
                !isValidAddress(distributorAddress) ||
                !isValidAddress(retailerAddress) ||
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

            const distributor = distributorAddress.trim().toLowerCase();
            const retailer = retailerAddress.trim().toLowerCase();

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
                        status,
                        distributor_company_id,
                        distributor_company_name,
                        retailer_company_id,
                        retailer_company_name
                    )
                    SELECT
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        'confirmed',
                        (
                            SELECT companies.id
                            FROM wallets
                                     INNER JOIN companies
                                                ON companies.id = wallets.company_id
                            WHERE wallets.address = ?
                        ),
                        (
                            SELECT companies.name
                            FROM wallets
                                     INNER JOIN companies
                                                ON companies.id = wallets.company_id
                            WHERE wallets.address = ?
                        ),
                        (
                            SELECT companies.id
                            FROM wallets
                                     INNER JOIN companies
                                                ON companies.id = wallets.company_id
                            WHERE wallets.address = ?
                        ),
                        (
                            SELECT companies.name
                            FROM wallets
                                     INNER JOIN companies
                                                ON companies.id = wallets.company_id
                            WHERE wallets.address = ?
                        )
                        WHERE EXISTS (
                        SELECT 1 FROM generated_ids
                        WHERE id = ?
                        AND entity_type = 'shipment'
                        AND status = 'confirmed'
                    )
                `).bind(
                    id,
                    cheeseId,
                    distributor,
                    retailer,
                    destination.trim(),
                    transactionHash || null,
                    distributor,
                    distributor,
                    retailer,
                    retailer,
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
