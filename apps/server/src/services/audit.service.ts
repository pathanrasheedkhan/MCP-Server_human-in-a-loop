
import { desc } from "drizzle-orm";
import { db } from "../database/db.js";
import { auditLogs } from "../database/schema.js";

export function listAuditLogs() {
  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .all();
}
