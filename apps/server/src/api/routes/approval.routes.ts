import { requireReviewer } from "../middleware/reviewer-auth.js";
import { Router } from "express";
import { db } from "../../database/db.js";
type AppDatabase = typeof db;
import * as z from "zod/v4";

import {
  getApprovalRequest,
  listApprovalRequests,
  decideApprovalRequest,
} from "../../services/approval.service.js";

import {
  listAuditLogs,
} from "../../services/audit.service.js";

export function createApprovalRouter(database: AppDatabase = db) {
const router = Router();

const routeParam = (value: string | string[]): string =>
  Array.isArray(value) ? value[0] : value;

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().min(5).max(500),
}).strict();

// GET all approval requests
router.get("/", (_req, res) => {
  const requests = listApprovalRequests(database);

  res.json({
    count: requests.length,
    requests,
  });
});

// GET audit history must precede /:id to avoid treating "audit" as an ID.
router.get("/audit/history", (_req, res) => {
  res.json({ logs: listAuditLogs(database) });
});

// GET a particular approval request
router.get("/:id", (req, res) => {
  const request = getApprovalRequest(routeParam(req.params.id), database);

  if (!request) {
    res.status(404).json({
      error: "Approval request not found",
    });
    return;
  }

  res.json(request);
});

// APPROVE or REJECT a request
router.post("/:id/decision", requireReviewer, (req, res) => {
  if (!req.reviewer) {
    res.status(401).json({ error: "Reviewer authentication required" });
    return;
  }

  const parsed = decisionSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid decision request",
      details: parsed.error.issues,
    });
    return;
  }

  try {
    const reviewer = req.reviewer as typeof req.reviewer & {
      username?: string;
      id?: string;
      name?: string;
      email?: string;
    };
    const reviewerIdentity =
      reviewer.username ?? reviewer.id ?? reviewer.name ?? reviewer.email ?? "unknown";

    const result = decideApprovalRequest(
      routeParam(req.params.id),
      parsed.data.decision,
      reviewerIdentity,
      parsed.data.reason,
      database
    );

    res.json({
      message: "Decision recorded successfully",
      approval: result,
      executionStarted: false,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown error";

    const status = message === "Approval request not found"
      ? 404
      : 409;

    res.status(status).json({
      error: message,
    });
  }
});

return router;
}

export default createApprovalRouter();
