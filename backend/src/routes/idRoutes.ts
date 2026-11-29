import { Router, Request, Response } from "express";
import {
    generateId,
    isEntityType
} from "../idGenerator.js";

const router = Router();

router.post("/:type", (req: Request, res: Response) => {
    try {
        const entityType = String(req.params.type).toLowerCase();

        if (!isEntityType(entityType)) {
            return res.status(400).json({
                success: false,
                message: "Invalid ID type"
            });
        }

        const id = generateId(entityType);

        return res.status(201).json({
            success: true,
            id,
            entityType,
            status: "reserved"
        });
    } catch (error) {
        console.error("ID generation error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to generate ID"
        });
    }
});

export default router;
