import { Router, Request, Response } from "express";
import db from "../database.js";
import {
    validateId,
    getReservedId,
    confirmId
} from "../idGenerator.js";

interface CheeseBatchRequest {
    id: string;
    milkBatchId: string;
    cheesemakerAddress: string;
    cheeseType: string;
    quantity: number;
    transactionHash?: string;
}

const router = Router();

router.get("/", (_req: Request, res: Response) => {
    try {
        const batches = db.prepare(`
            SELECT
                cheese_batches.*,
                milk_batches.origin AS milk_origin,
                milk_batches.farmer_address
            FROM cheese_batches
            LEFT JOIN milk_batches
                ON cheese_batches.milk_batch_id = milk_batches.id
            ORDER BY cheese_batches.created_at DESC
        `).all();

        return res.json({
            success: true,
            data: batches
        });
    } catch (error) {
        console.error("Fetching cheese batches failed:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve cheese batches"
        });
    }
});

router.get("/:id", (req: Request, res: Response) => {
    try {
        const batch = db.prepare(`
            SELECT *
            FROM cheese_batches
            WHERE id = ?
        `).get(req.params.id);

        if (!batch) {
            return res.status(404).json({
                success: false,
                message: "Cheese batch not found"
            });
        }

        return res.json({
            success: true,
            data: batch
        });
    } catch (error) {
        console.error("Fetching cheese batch failed:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve cheese batch"
        });
    }
});

router.post(
    "/",
    (req: Request<{}, {}, CheeseBatchRequest>, res: Response) => {
        try {
            const {
                id,
                milkBatchId,
                cheesemakerAddress,
                cheeseType,
                quantity,
                transactionHash
            } = req.body;

            if (
                !validateId(id) ||
                !validateId(milkBatchId) ||
                typeof cheesemakerAddress !== "string" ||
                !cheesemakerAddress.trim() ||
                typeof cheeseType !== "string" ||
                !cheeseType.trim() ||
                !Number.isFinite(quantity) ||
                quantity <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Missing or invalid cheese batch information"
                });
            }

            const reservation = getReservedId(id, "cheese");

            if (!reservation || reservation.status !== "reserved") {
                return res.status(400).json({
                    success: false,
                    message: "Cheese batch ID is not available"
                });
            }

            const milkBatch = db.prepare(`
                SELECT id
                FROM milk_batches
                WHERE id = ?
            `).get(milkBatchId);

            if (!milkBatch) {
                return res.status(404).json({
                    success: false,
                    message: "Referenced milk batch does not exist in the database"
                });
            }

            const saveBatch = db.transaction(() => {
                db.prepare(`
                    INSERT INTO cheese_batches (
                        id,
                        milk_batch_id,
                        cheesemaker_address,
                        cheese_type,
                        quantity,
                        transaction_hash,
                        status
                    )
                    VALUES (?, ?, ?, ?, ?, ?, 'confirmed')
                `).run(
                    id,
                    milkBatchId,
                    cheesemakerAddress.trim(),
                    cheeseType.trim(),
                    quantity,
                    transactionHash || null
                );

                if (!confirmId(id, "cheese")) {
                    throw new Error("Could not confirm cheese batch ID");
                }
            });

            saveBatch();

            return res.status(201).json({
                success: true,
                message: "Cheese batch saved successfully",
                data: {
                    id,
                    status: "confirmed"
                }
            });
        } catch (error) {
            console.error("Saving cheese batch failed:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to save cheese batch"
            });
        }
    }
);

export default router;
