
import {
  sqliteTable,
  text,
  integer,
  index,
} from "drizzle-orm/sqlite-core";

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
