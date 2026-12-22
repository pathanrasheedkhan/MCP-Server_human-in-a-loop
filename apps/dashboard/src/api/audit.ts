import type { AuditLogResponse } from "../types/audit";

export async function getAuditLogs(): Promise<AuditLogResponse> {
  const response = await fetch("/api/approvals/audit/history");

  if (!response.ok) {
    throw new Error("Failed to fetch audit history");
  }

  return response.json();
}