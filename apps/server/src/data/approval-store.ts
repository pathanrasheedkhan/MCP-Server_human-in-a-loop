
export type ApprovalAction =
  | "CREATE_DEPLOYMENT"
  | "RESTART_SERVICE"
  | "ROLLBACK_DEPLOYMENT";

export interface ApprovalRequest {
  id: string;
  action: ApprovalAction;
  details: Record<string, string>;
  status: "PENDING";
  createdAt: string;
}

const approvalRequests = new Map<string, ApprovalRequest>();

export function createApprovalRequest(
  action: ApprovalAction,
  details: Record<string, string>
): ApprovalRequest {

  const request: ApprovalRequest = {
    id: crypto.randomUUID(),
    action,
    details,
    status: "PENDING",
    createdAt: new Date().toISOString(),
  };

  approvalRequests.set(request.id, request);

  return request;
}

export function getApprovalRequest(
  id: string
): ApprovalRequest | undefined {
  return approvalRequests.get(id);
}
