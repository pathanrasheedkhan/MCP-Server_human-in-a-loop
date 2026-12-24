
import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import type {
  ExecutionOperationType,
  ExecutionStatus,
} from "../types/execution.js";

export const approvals = sqliteTable(
  "approvals",
  {
    id: text("id").primaryKey(),

    action: text("action").notNull(),

    details: text("details").notNull(),

    status: text("status")
      .notNull()
      .default("PENDING"),

    requestedBy: text("requested_by")
      .notNull()
      .default("ai-agent"),

    createdAt: integer("created_at", {
      mode: "timestamp_ms",
    }).notNull(),

    decidedAt: integer("decided_at", {
      mode: "timestamp_ms",
    }),

    decidedBy: text("decided_by"),

    decisionReason: text("decision_reason"),
  },
  (table) => [
    index("approvals_status_idx").on(table.status),
  ]
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),

    approvalId: text("approval_id")
      .references(() => approvals.id, {
        onDelete: "set null",
      }),

    eventType: text("event_type").notNull(),

    actor: text("actor").notNull(),

    details: text("details").notNull(),

    createdAt: integer("created_at", {
      mode: "timestamp_ms",
    }).notNull(),
  },
  (table) => [
    index("audit_approval_idx").on(table.approvalId),
  ]
);

export const executions = sqliteTable(
  "executions",
  {
    id: text("id").primaryKey(),

    requestId: text("request_id")
      .notNull()
      .references(() => approvals.id, { onDelete: "restrict" }),

    operationType: text("operation_type").$type<ExecutionOperationType>().notNull(),

    status: text("status").$type<ExecutionStatus>().notNull(),

    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),

    completedAt: integer("completed_at", { mode: "timestamp_ms" }),

    result: text("result"),

    failureReason: text("failure_reason"),

    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("executions_request_id_unique").on(table.requestId),
    index("executions_status_idx").on(table.status),
    check(
      "executions_status_check",
      sql`${table.status} in ('RUNNING', 'SUCCEEDED', 'FAILED')`
    ),
  ]
);

export const reviewerSessions = sqliteTable(
  "reviewer_sessions",
  {
    id: text("id").primaryKey(),
    reviewerId: text("reviewer_id").notNull(),
    expiresAt: integer("expires_at").notNull(),
    revokedAt: integer("revoked_at"),
  },
  (table) => [index("reviewer_sessions_expiry_idx").on(table.expiresAt)]
);
