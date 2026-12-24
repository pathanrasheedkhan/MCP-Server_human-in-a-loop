// import { and, desc, eq } from "drizzle-orm";

// import { db } from "../database/db.js";
// import { auditLogs, executions } from "../database/schema.js";
// import { recordAuditEvent } from "./audit.service.js";
// import type { NewExecutionRecord } from "../types/execution.js";

// /** Inserts at most one execution for a request, even when callers race. */
// export function createExecutionRecord(record: NewExecutionRecord) {
//   return db.transaction((tx) => {
//     const inserted = tx
//       .insert(executions)
//       .values(record)
//       .onConflictDoNothing({ target: executions.requestId })
//       .returning()
//       .get();

//     if (inserted) {
//       recordAuditEvent({
//         approvalId: record.requestId,
//         executionId: inserted.id,
//         eventType: "EXECUTION_STARTED",
//         operationType: inserted.operationType,
//         actor: "execution-engine",
//         metadata: { status: inserted.status },
//       }, (row) => { tx.insert(auditLogs).values(row).run(); });
//       return inserted;
//     }

//     return tx
//       .select()
//       .from(executions)
//       .where(eq(executions.requestId, record.requestId))
//       .limit(1)
//       .get();
//   });
// }

// export function getExecutionByRequestId(requestId: string) {
//   return db
//     .select()
//     .from(executions)
//     .where(eq(executions.requestId, requestId))
//     .limit(1)
//     .get();
// }

// export function getExecutionById(id: string) {
//   return db
//     .select()
//     .from(executions)
//     .where(eq(executions.id, id))
//     .limit(1)
//     .get();
// }

// export function listExecutionRecords() {
//   return db
//     .select()
//     .from(executions)
//     .orderBy(desc(executions.createdAt))
//     .all();
// }

// export function updateExecutionRecord(
//   id: string,
//   update: Partial<Pick<NewExecutionRecord,
//     "status" | "completedAt" | "result" | "failureReason"
//   >>
// ) {
//   return db.transaction((tx) => {
//     const updated = tx
//       .update(executions)
//       .set(update)
//       .where(and(eq(executions.id, id), eq(executions.status, "RUNNING")))
//       .returning()
//       .get();

//     if (updated && (update.status === "SUCCEEDED" || update.status === "FAILED")) {
//       recordAuditEvent({
//         approvalId: updated.requestId,
//         executionId: updated.id,
//         eventType: update.status === "SUCCEEDED"
//           ? "EXECUTION_SUCCEEDED"
//           : "EXECUTION_FAILED",
//         operationType: updated.operationType,
//         actor: "execution-engine",
//         metadata: {
//           status: updated.status,
//           result: updated.result,
//           failureReason: updated.failureReason,
//         },
//       }, (row) => { tx.insert(auditLogs).values(row).run(); });
//     }

//     return updated;
//   });
// }

import { and, desc, eq } from "drizzle-orm";

import { db } from "../database/db.js";
type AppDatabase = typeof db;

import { auditLogs, executions } from "../database/schema.js";
import { recordAuditEvent } from "./audit.service.js";
import type { NewExecutionRecord } from "../types/execution.js";

/** Inserts at most one execution for a request, even when callers race. */
export function createExecutionRecord(
  record: NewExecutionRecord,
  database: AppDatabase = db
) {
  return database.transaction((tx) => {
    const inserted = tx
      .insert(executions)
      .values(record)
      .onConflictDoNothing({ target: executions.requestId })
      .returning()
      .get();

    if (inserted) {
      recordAuditEvent({
        approvalId: record.requestId,
        executionId: inserted.id,
        eventType: "EXECUTION_STARTED",
        operationType: inserted.operationType,
        actor: "execution-engine",
        metadata: { status: inserted.status },
      }, (row) => {
        tx.insert(auditLogs).values(row).run();
      });

      return inserted;
    }

    return tx
      .select()
      .from(executions)
      .where(eq(executions.requestId, record.requestId))
      .limit(1)
      .get();
  });
}

export function getExecutionByRequestId(
  requestId: string,
  database: AppDatabase = db
) {
  return database
    .select()
    .from(executions)
    .where(eq(executions.requestId, requestId))
    .limit(1)
    .get();
}

export function getExecutionById(
  id: string,
  database: AppDatabase = db
) {
  return database
    .select()
    .from(executions)
    .where(eq(executions.id, id))
    .limit(1)
    .get();
}

export function listExecutionRecords(database: AppDatabase = db) {
  return database
    .select()
    .from(executions)
    .orderBy(desc(executions.createdAt))
    .all();
}

export function updateExecutionRecord(
  id: string,
  update: Partial<Pick<NewExecutionRecord,
    "status" | "completedAt" | "result" | "failureReason"
  >>,
  database: AppDatabase = db
) {
  return database.transaction((tx) => {
    const updated = tx
      .update(executions)
      .set(update)
      .where(and(
        eq(executions.id, id),
        eq(executions.status, "RUNNING")
      ))
      .returning()
      .get();

    if (updated &&
      (update.status === "SUCCEEDED" || update.status === "FAILED")) {
      recordAuditEvent({
        approvalId: updated.requestId,
        executionId: updated.id,
        eventType: update.status === "SUCCEEDED"
          ? "EXECUTION_SUCCEEDED"
          : "EXECUTION_FAILED",
        operationType: updated.operationType,
        actor: "execution-engine",
        metadata: {
          status: updated.status,
          result: updated.result,
          failureReason: updated.failureReason,
        },
      }, (row) => {
        tx.insert(auditLogs).values(row).run();
      });
    }

    return updated;
  });
}