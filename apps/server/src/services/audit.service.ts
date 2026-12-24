
// import { randomUUID } from "node:crypto";
// import { desc } from "drizzle-orm";
// import { db } from "../database/db.js";
// import { auditLogs } from "../database/schema.js";

// export type AuditEventType =
//   | "REQUEST_CREATED"
//   | "REQUEST_APPROVED"
//   | "REQUEST_REJECTED"
//   | "EXECUTION_REQUESTED"
//   | "EXECUTION_STARTED"
//   | "EXECUTION_SUCCEEDED"
//   | "EXECUTION_FAILED"
//   | "EXECUTION_DUPLICATE_BLOCKED"
//   | "EXECUTION_REJECTED_UNAPPROVED";

// export interface AuditEventInput {
//   approvalId: string;
//   executionId?: string;
//   eventType: AuditEventType;
//   operationType: string;
//   actor: string;
//   metadata?: Record<string, unknown>;
//   createdAt?: Date;
// }

// type AuditLogInsert = typeof auditLogs.$inferInsert;

// function createAuditLogRow(event: AuditEventInput): AuditLogInsert {
//   return {
//     id: randomUUID(),
//     approvalId: event.approvalId,
//     eventType: event.eventType,
//     actor: event.actor,
//     details: JSON.stringify({
//       executionId: event.executionId ?? null,
//       operationType: event.operationType,
//       metadata: event.metadata ?? {},
//     }),
//     createdAt: event.createdAt ?? new Date(),
//   };
// }

// /** Writes through the existing audit table, optionally inside a caller transaction. */
// export function recordAuditEvent(
//   event: AuditEventInput,
//   insert: (row: AuditLogInsert) => void = (row) => {
//     db.insert(auditLogs).values(row).run();
//   }
// ): string {
//   const row = createAuditLogRow(event);
//   insert(row);
//   return row.id;
// }

// export function listAuditLogs() {
//   return db
//     .select()
//     .from(auditLogs)
//     .orderBy(desc(auditLogs.createdAt))
//     .all();
// }
import { randomUUID } from "node:crypto";
import { desc, sql } from "drizzle-orm";

import { db } from "../database/db.js";
type AppDatabase = typeof db;

import { auditLogs } from "../database/schema.js";

export type AuditEventType =
  | "REQUEST_CREATED"
  | "REQUEST_APPROVED"
  | "REQUEST_REJECTED"
  | "EXECUTION_REQUESTED"
  | "EXECUTION_STARTED"
  | "EXECUTION_SUCCEEDED"
  | "EXECUTION_FAILED"
  | "EXECUTION_DUPLICATE_BLOCKED"
  | "EXECUTION_REJECTED_UNAPPROVED";

export interface AuditEventInput {
  approvalId: string;
  executionId?: string;
  eventType: AuditEventType;
  operationType: string;
  actor: string;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
}

type AuditLogInsert = typeof auditLogs.$inferInsert;

function createAuditLogRow(event: AuditEventInput): AuditLogInsert {
  return {
    id: randomUUID(),
    approvalId: event.approvalId,
    eventType: event.eventType,
    actor: event.actor,
    details: JSON.stringify({
      executionId: event.executionId ?? null,
      operationType: event.operationType,
      metadata: event.metadata ?? {},
    }),
    createdAt: event.createdAt ?? new Date(),
  };
}

/** Writes through the audit table, optionally inside a caller transaction. */
export function recordAuditEvent(
  event: AuditEventInput,
  insert?: (row: AuditLogInsert) => void,
  database: AppDatabase = db
): string {
  const row = createAuditLogRow(event);

  if (insert) {
    insert(row);
  } else {
    database.insert(auditLogs).values(row).run();
  }

  return row.id;
}

export function listAuditLogs(database: AppDatabase = db) {
  return database
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt), desc(sql`rowid`))
    .all();
}
