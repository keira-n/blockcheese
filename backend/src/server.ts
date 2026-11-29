import "dotenv/config";

import express, {
    Request,
    Response,
    NextFunction
} from "express";
import cors from "cors";

import "./database.js";

import idRoutes from "./routes/idRoutes.js";
import batchRoutes from "./routes/batchRoutes.js";
import cheeseRoutes from "./routes/cheeseRoutes.js";
import shipmentRoutes from "./routes/shipmentRoutes.js";

const app = express();

const PORT = Number(process.env.PORT) || 5000;

app.use(cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:5173"
}));

app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
    res.json({
        name: "BlockCheese API",
        status: "running"
    });
});

app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
        success: true,
        message: "BlockCheese backend is running"
    });
});

app.use("/api/ids", idRoutes);
app.use("/api/milk-batches", batchRoutes);
app.use("/api/cheese-batches", cheeseRoutes);
app.use("/api/shipments", shipmentRoutes);

app.use((_req: Request, res: Response) => {
    res.status(404).json({
        success: false,
        message: "API endpoint not found"
    });
});

app.use((
    error: Error,
    _req: Request,
    res: Response,
    _next: NextFunction
) => {
    console.error("Unexpected API error:", error);

    res.status(500).json({
        success: false,
        message: "An unexpected server error occurred"
    });
});

app.listen(PORT, () => {
    console.log(`BlockCheese API running at http://localhost:${PORT}`);
});
