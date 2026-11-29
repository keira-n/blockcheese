import { Router, Request, Response } from "express";
import db from "../database.js";
import {
    validateId,
    getReservedId,
    confirmId
} from "../idGenerator.js";

interface MilkBatchRequest {
    id: string;
    farmerAddress: string;
    origin: string;
    productionDate: number;
    quantity: number;
    metadataUri?: string;
    transactionHash?: string;
}

const router = Router();

router.get("/", (_req: Request, res: Response) => {
    try {
        const batches = db.prepare(`
            SELECT *
            FROM milk_batches
            ORDER BY created_at DESC
        `).all();

        return res.json({
            success: true,
            data: batches
        });
    } catch (error) {
        console.error("Fetching milk batches failed:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve milk batches"
        });
    }
});

router.get("/:id", (req: Request, res: Response) => {
    try {
        const batch = db.prepare(`
            SELECT *
            FROM milk_batches
            WHERE id = ?
        `).get(req.params.id);

        if (!batch) {
            return res.status(404).json({
                success: false,
                message: "Milk batch not found"
            });
        }

        return res.json({
            success: true,
            data: batch
        });
    } catch (error) {
        console.error("Fetching milk batch failed:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve milk batch"
        });
    }
});

router.post("/", (req: Request<{}, {}, MilkBatchRequest>, res: Response) => {
    try {
        const {
            id,
            farmerAddress,
            origin,
            productionDate,
            quantity,
            metadataUri,
            transactionHash
        } = req.body;

        if (
            !validateId(id) ||
            typeof farmerAddress !== "string" ||
            !farmerAddress.trim() ||
            typeof origin !== "string" ||
            !origin.trim() ||
            !Number.isSafeInteger(productionDate) ||
            !Number.isFinite(quantity) ||
            quantity <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Missing or invalid milk batch information"
            });
        }

        const reservation = getReservedId(id, "milk");

        if (!reservation || reservation.status !== "reserved") {
            return res.status(400).json({
                success: false,
                message: "Milk batch ID is not available"
            });
        }

        const saveBatch = db.transaction(() => {
            db.prepare(`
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
                VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed')
            `).run(
                id,
                farmerAddress.trim(),
                origin.trim(),
                productionDate,
                quantity,
                metadataUri || null,
                transactionHash || null
            );

            if (!confirmId(id, "milk")) {
                throw new Error("Could not confirm milk batch ID");
            }
        });

        saveBatch();

        return res.status(201).json({
            success: true,
            message: "Milk batch saved successfully",
            data: {
                id,
                status: "confirmed"
            }
        });
    } catch (error) {
        console.error("Saving milk batch failed:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to save milk batch"
        });
    }
});

export default router;
