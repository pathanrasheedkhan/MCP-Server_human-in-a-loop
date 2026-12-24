
import express from "express";
import { db } from "../../database/db.js";
type AppDatabase = typeof db;
import healthRoutes from "./health.routes.js";
import { createApprovalRouter } from "./approval.routes.js";
import { createExecutionRouter, createRequestExecutionRouter } from "./execution.routes.js";

export function createApp(database: AppDatabase = db) {
const app = express();

app.use(express.json());

app.use("/health", healthRoutes);
app.use("/api/approvals", createApprovalRouter(database));
app.use("/api/executions", createExecutionRouter(database));
app.use("/api/requests", createRequestExecutionRouter(database));

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof SyntaxError && "body" in error) {
    res.status(400).json({ error: "Malformed JSON" });
    return;
  }
  res.status(500).json({ error: "Internal server error" });
});

return app;
}

export default createApp();
