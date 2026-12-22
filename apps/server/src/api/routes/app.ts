
import express from "express";
import healthRoutes from "./health.routes.js";
import approvalRoutes from "./approval.routes.js";
import executionRoutes, { requestExecutionRouter } from "./execution.routes.js";

const app = express();

app.use(express.json());

app.use("/health", healthRoutes);
app.use("/api/approvals", approvalRoutes);
app.use("/api/executions", executionRoutes);
app.use("/api/requests", requestExecutionRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

export default app;
