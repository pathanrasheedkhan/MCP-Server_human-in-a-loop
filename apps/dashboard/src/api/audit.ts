import type { AuditLogResponse } from "../types/audit";
import { apiFetch } from "./client";

export async function getAuditLogs(): Promise<AuditLogResponse> {
  const response = await apiFetch("/api/approvals/audit/history");

  if (!response.ok) {
    throw new Error("Failed to fetch audit history");
  }

  return response.json();
}
