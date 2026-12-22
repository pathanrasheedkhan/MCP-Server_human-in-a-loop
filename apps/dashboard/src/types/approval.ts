
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";

export type ApprovalAction =
  | "CREATE_DEPLOYMENT"
  | "RESTART_SERVICE"
  | "ROLLBACK_DEPLOYMENT";

export interface ApprovalRequest {
  id: string;
  action: ApprovalAction;
  details: string;
  status: ApprovalStatus;
  requestedBy: string;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
}

export interface ApprovalListResponse {
  count: number;
  requests: ApprovalRequest[];
}
