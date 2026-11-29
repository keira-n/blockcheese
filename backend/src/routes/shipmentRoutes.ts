import { Router, Request, Response } from "express";
import db from "../database.js";
import {
    validateId,
    getReservedId,
    confirmId
} from "../idGenerator.js";

interface ShipmentRequest {
    id: string;
    cheeseId: string;
    distributorAddress: string;
    retailerAddress: string;
    destination: string;
    transactionHash?: string;
}

const router = Router();

router.get("/", (_req: Request, res: Response) => {
    try {
        const shipments = db.prepare(`
            SELECT
                shipments.*,
                cheese_batches.cheese_type,
                cheese_batches.milk_batch_id
            FROM shipments
            LEFT JOIN cheese_batches
                ON shipments.cheese_id = cheese_batches.id
            ORDER BY shipments.created_at DESC
        `).all();

        return res.json({
            success: true,
            data: shipments
        });
    } catch (error) {
        console.error("Fetching shipments failed:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve shipments"
        });
    }
});

router.get("/:id", (req: Request, res: Response) => {
    try {
        const shipment = db.prepare(`
            SELECT *
            FROM shipments
            WHERE id = ?
        `).get(req.params.id);

        if (!shipment) {
            return res.status(404).json({
                success: false,
                message: "Shipment not found"
            });
        }

        return res.json({
            success: true,
            data: shipment
        });
    } catch (error) {
        console.error("Fetching shipment failed:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve shipment"
        });
    }
});

router.post(
    "/",
    (req: Request<{}, {}, ShipmentRequest>, res: Response) => {
        try {
            const {
                id,
                cheeseId,
                distributorAddress,
                retailerAddress,
                destination,
                transactionHash
            } = req.body;

            if (
                !validateId(id) ||
                !validateId(cheeseId) ||
                typeof distributorAddress !== "string" ||
                !distributorAddress.trim() ||
                typeof retailerAddress !== "string" ||
                !retailerAddress.trim() ||
                typeof destination !== "string" ||
                !destination.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Missing or invalid shipment information"
                });
            }

            const reservation = getReservedId(id, "shipment");

            if (!reservation || reservation.status !== "reserved") {
                return res.status(400).json({
                    success: false,
                    message: "Shipment ID is not available"
                });
            }

            const cheeseBatch = db.prepare(`
                SELECT id
                FROM cheese_batches
                WHERE id = ?
            `).get(cheeseId);

            if (!cheeseBatch) {
                return res.status(404).json({
                    success: false,
                    message: "Referenced cheese batch does not exist in the database"
                });
            }

            const saveShipment = db.transaction(() => {
                db.prepare(`
                    INSERT INTO shipments (
                        id,
                        cheese_id,
                        distributor_address,
                        retailer_address,
                        destination,
                        transaction_hash,
                        status
                    )
                    VALUES (?, ?, ?, ?, ?, ?, 'confirmed')
                `).run(
                    id,
                    cheeseId,
                    distributorAddress.trim(),
                    retailerAddress.trim(),
                    destination.trim(),
                    transactionHash || null
                );

                if (!confirmId(id, "shipment")) {
                    throw new Error("Could not confirm shipment ID");
                }
            });

            saveShipment();

            return res.status(201).json({
                success: true,
                message: "Shipment saved successfully",
                data: {
                    id,
                    status: "confirmed"
                }
            });
        } catch (error) {
            console.error("Saving shipment failed:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to save shipment"
            });
        }
    }
);

export default router;
