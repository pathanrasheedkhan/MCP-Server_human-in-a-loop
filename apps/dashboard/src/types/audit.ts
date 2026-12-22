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

export interface AuditLog {
  id: string;
  approvalId: string;
  eventType: AuditEventType;
  actor: string;
  details: string;
  createdAt: string;
}

export interface AuditLogResponse {
  logs: AuditLog[];
}
