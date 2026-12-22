export type ExecutionStatus = "RUNNING" | "SUCCEEDED" | "FAILED";

export type ExecutionOperationType =
  | "CREATE_DEPLOYMENT"
  | "RESTART_SERVICE"
  | "ROLLBACK_DEPLOYMENT";

export interface ExecutionRecord {
  id: string;
  requestId: string;
  operationType: ExecutionOperationType;
  status: ExecutionStatus;
  startedAt: string;
  completedAt: string | null;
  result: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface ExecutionListResponse {
  count: number;
  executions: ExecutionRecord[];
}

export interface ExecutionStartResponse {
  message: string;
  executionId: string;
  status: ExecutionStatus;
}
