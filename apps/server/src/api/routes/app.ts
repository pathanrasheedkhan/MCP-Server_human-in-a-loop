
import express from "express";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createAuthRouter } from "./auth.routes.js";
import { createRequireReviewer, requireCsrf } from "../middleware/reviewer-auth.js";
import { db } from "../../database/db.js";
import { dashboardOrigin, isMutationMethod } from "../../config.js";
type AppDatabase = typeof db;
// The Docker image puts the dashboard build in dist/dashboard. It is absent in local development.
const dashboardDir = fileURLToPath(new URL("../../dashboard", import.meta.url));
import healthRoutes from "./health.routes.js";
import { createApprovalRouter } from "./approval.routes.js";
import { createExecutionRouter, createRequestExecutionRouter } from "./execution.routes.js";

export function createApp(database: AppDatabase = db) {
const app = express();

app.use(express.json());

const allowedOrigin = dashboardOrigin();
app.use((req, res, next) => {
  const origin = req.get("Origin");
  if (origin === allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  }
  if (req.method === "OPTIONS") {
    res.sendStatus(origin === allowedOrigin ? 204 : 403);
    return;
  }
  if (isMutationMethod(req.method) && origin !== allowedOrigin) {
    res.status(403).json({ error: "Trusted Origin required" });
    return;
  }
  next();
});

app.use("/health", healthRoutes);
const requireReviewer = createRequireReviewer(database);
app.use("/api/auth", createAuthRouter(database));
app.use("/api/approvals", requireReviewer, requireCsrf, createApprovalRouter(database));
app.use("/api/executions", requireReviewer, requireCsrf, createExecutionRouter(database));
app.use("/api/requests", requireReviewer, requireCsrf, createRequestExecutionRouter(database));

app.use(express.static(dashboardDir, { redirect: false }));

// SPA fallback: only browser page requests outside the API and health check.
app.use((req, res, next) => {
  const isPageRequest = (req.method === "GET" || req.method === "HEAD")
    && !/^\/(api|health)(\/|$)/i.test(req.path)
    && !extname(req.path)
    && req.accepts(["json", "html"]) === "html";
  if (!isPageRequest) {
    next();
    return;
  }
  res.sendFile("index.html", { root: dashboardDir }, (error) => {
    if (error && !res.headersSent) next();
  });
});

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
