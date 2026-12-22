
import { Router } from "express";
import * as z from "zod/v4";

import {
  getApprovalRequest,
  listApprovalRequests,
  decideApprovalRequest,
} from "../../services/approval.service.js";

import {
  listAuditLogs,
} from "../../services/audit.service.js";

const router = Router();

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewerId: z.string().min(1),
  reason: z.string().min(5).max(500),
});

// GET all approval requests
router.get("/", (_req, res) => {
  const requests = listApprovalRequests();

  res.json({
    count: requests.length,
    requests,
  });
});

// GET a particular approval request
router.get("/:id", (req, res) => {
  const request = getApprovalRequest(req.params.id);

  if (!request) {
    res.status(404).json({
      error: "Approval request not found",
    });
    return;
  }

  res.json(request);
});

// APPROVE or REJECT a request
router.post("/:id/decision", (req, res) => {
  const parsed = decisionSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid decision request",
      details: parsed.error.issues,
    });
    return;
  }

  try {
    const result = decideApprovalRequest(
      req.params.id,
      parsed.data.decision,
      parsed.data.reviewerId,
      parsed.data.reason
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

// GET audit history
router.get("/audit/history", (_req, res) => {
  res.json({
    logs: listAuditLogs(),
  });
});

export default router;
