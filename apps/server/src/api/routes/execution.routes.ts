import { Router } from "express";
import * as z from "zod/v4";
import { db } from "../../database/db.js";
type AppDatabase = typeof db;

import { executeApprovedRequest, ExecutionRequestError } from "../../services/execution.service.js";
import {
  getExecutionById,
  getExecutionByRequestId,
  listExecutionRecords,
} from "../../services/execution.repository.js";
import { getApprovalRequest } from "../../services/approval.service.js";

const idSchema = z.string().uuid();

export function createExecutionRouter(database: AppDatabase = db) {
const router = Router();
router.post("/:requestId", async (req, res) => {
  const parsed = idSchema.safeParse(req.params.requestId);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  try {
    const execution = await executeApprovedRequest(parsed.data, "rest-api", database);
    res.status(execution.status === "RUNNING" ? 202 : 200).json({
      message: execution.status === "RUNNING"
        ? "Execution accepted or already running"
        : "Execution already completed",
      executionId: execution.id,
      status: execution.status,
    });
  } catch (error) {
    if (error instanceof ExecutionRequestError) {
      const status = error.message === "Approval request not found"
        ? 404
        : error.message === "Approval request is not approved"
          ? 409
          : 400;
      res.status(status).json({ error: error.message });
      return;
    }

    res.status(500).json({ error: "Unable to start execution" });
  }
});

router.get("/", (_req, res) => {
  const executions = listExecutionRecords(database);
  res.json({ count: executions.length, executions });
});

router.get("/:executionId", (req, res) => {
  const parsed = idSchema.safeParse(req.params.executionId);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid execution ID" });
    return;
  }

  const execution = getExecutionById(parsed.data, database);
  if (!execution) {
    res.status(404).json({ error: "Execution not found" });
    return;
  }

  res.json(execution);
});

return router;
}

export default createExecutionRouter();

export function createRequestExecutionRouter(database: AppDatabase = db) {
const requestExecutionRouter = Router();
requestExecutionRouter.get("/:requestId/execution", (req, res) => {
  const parsed = idSchema.safeParse(req.params.requestId);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  const request = getApprovalRequest(parsed.data, database);
  if (!request) {
    res.status(404).json({ error: "Approval request not found" });
    return;
  }

  const execution = getExecutionByRequestId(parsed.data, database);
  if (!execution) {
    res.status(404).json({ error: "No execution found for this request" });
    return;
  }

  res.json(execution);
});
return requestExecutionRouter;
}

export const requestExecutionRouter = createRequestExecutionRouter();
