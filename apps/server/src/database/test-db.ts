import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

import * as schema from "./schema.js";

export const testSqlite = new Database(":memory:");

testSqlite.pragma("foreign_keys = ON");

export const testDb = drizzle({
  client: testSqlite,
  schema,
});

testSqlite.exec(`
  CREATE TABLE approvals (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    requested_by TEXT NOT NULL DEFAULT 'ai-agent',
    created_at INTEGER NOT NULL,
    decided_at INTEGER,
    decided_by TEXT,
    decision_reason TEXT
  );
  CREATE INDEX approvals_status_idx ON approvals(status);

  CREATE TABLE audit_logs (
    id TEXT PRIMARY KEY,
    approval_id TEXT REFERENCES approvals(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    actor TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX audit_approval_idx ON audit_logs(approval_id);

  CREATE TABLE executions (
    id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL REFERENCES approvals(id) ON DELETE RESTRICT,
    operation_type TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('RUNNING', 'SUCCEEDED', 'FAILED')),
    started_at INTEGER NOT NULL,
    completed_at INTEGER,
    result TEXT,
    failure_reason TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE UNIQUE INDEX executions_request_id_unique
  ON executions(request_id);
  CREATE INDEX executions_status_idx ON executions(status);

  CREATE TABLE reviewer_sessions (
    id TEXT PRIMARY KEY,
    reviewer_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER
  );
  CREATE INDEX reviewer_sessions_expiry_idx ON reviewer_sessions(expires_at);
`);
