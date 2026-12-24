import type {
  ExecutionListResponse,
  ExecutionStartResponse,
} from "../types/execution";
import { apiFetch } from "./client";

export async function getExecutions(): Promise<ExecutionListResponse> {
  const response = await apiFetch("/api/executions");
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to fetch executions");
  }

  return data;
}

export async function startExecution(
  requestId: string
): Promise<ExecutionStartResponse> {
  const response = await apiFetch(`/api/executions/${requestId}`, {
    method: "POST",
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to start execution");
  }

  return data;
}
