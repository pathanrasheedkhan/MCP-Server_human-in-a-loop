
import type {
  ApprovalListResponse,
  ApprovalRequest,
} from "../types/approval";
import { apiFetch } from "./client";

export async function getApprovals(): Promise<ApprovalListResponse> {
  const response = await apiFetch("/api/approvals");

  if (!response.ok) {
    throw new Error("Failed to fetch approval requests");
  }

  return response.json();
}

export async function decideApproval(
  id: string,
  decision: "APPROVED" | "REJECTED",
  reason: string
): Promise<ApprovalRequest> {
  const response = await apiFetch(`/api/approvals/${id}/decision`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      decision,
      reason,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to submit decision");
  }

  return data.approval;
}
