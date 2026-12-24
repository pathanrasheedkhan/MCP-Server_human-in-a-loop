
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";

import { db } from "../database/db.js";
type AppDatabase = typeof db;

import {
  approvals,
  auditLogs,
} from "../database/schema.js";


export type ApprovalAction =
  | "CREATE_DEPLOYMENT"
  | "RESTART_SERVICE"
  | "ROLLBACK_DEPLOYMENT";

export type ApprovalDecision =
  | "APPROVED"
  | "REJECTED";

export function createApprovalRequest(
  action: ApprovalAction,
  details: Record<string, string>,
  database: AppDatabase = db
) {
  return database.transaction((tx) => {
    const id = randomUUID();
    const now = new Date();

    const request = tx
      .insert(approvals)
      .values({
        id,
        action,
        details: JSON.stringify(details),
        status: "PENDING",
        requestedBy: "ai-agent",
        createdAt: now,
      })
      .returning()
      .get();

    if (!request) {
      throw new Error("Failed to create approval request");
    }

    tx.insert(auditLogs).values({
      id: randomUUID(),
      approvalId: id,
      eventType: "REQUEST_CREATED",
      actor: "ai-agent",
      details: JSON.stringify({ action, details }),
      createdAt: now,
    }).run();

    return request;
  });
}

export function getApprovalRequest(id: string, database: AppDatabase = db) {
  const request = database
    .select()
    .from(approvals)
    .where(eq(approvals.id, id))
    .limit(1)
    .get();

  return request;
}

// export function listApprovalRequests() {
//   return db
//     .select()
//     .from(approvals)
//     .orderBy(desc(approvals.createdAt));
// }
export function listApprovalRequests(database: AppDatabase = db) {
  return  database
    .select()
    .from(approvals)
    .orderBy(desc(approvals.createdAt))
    .all();
}

export function decideApprovalRequest(
  id: string,
  decision: ApprovalDecision,
  reviewerId: string,
  reason: string,
  database: AppDatabase = db

) {
  return database.transaction((tx) => {
    const now = new Date();

    // Only a pending request can receive a decision.
    const updated = tx
      .update(approvals)
      .set({
        status: decision,
        decidedAt: now,
        decidedBy: reviewerId,
        decisionReason: reason,
      })
      .where(
        and(
          eq(approvals.id, id),
          eq(approvals.status, "PENDING")
        )
      )
      .returning()
      .get();

    if (!updated) {
      const existing = tx
        .select()
        .from(approvals)
        .where(eq(approvals.id, id))
        .limit(1)
        .get();

      if (!existing) {
        throw new Error("Approval request not found");
      }

      throw new Error(
        `Request has already been decided: ${existing.status}`
      );
    }

    tx.insert(auditLogs).values({
      id: randomUUID(),
      approvalId: id,
      eventType: `REQUEST_${decision}`,
      actor: reviewerId,
      details: JSON.stringify({
        decision,
        reason,
      }),
      createdAt: now,
    }).run();

    return updated;
  });
}
