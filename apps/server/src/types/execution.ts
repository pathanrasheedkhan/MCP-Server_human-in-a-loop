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
  startedAt: Date;
  completedAt: Date | null;
  result: string | null;
  failureReason: string | null;
  createdAt: Date;
}

export interface NewExecutionRecord {
  id: string;
  requestId: string;
  operationType: ExecutionOperationType;
  status: ExecutionStatus;
  startedAt: Date;
  completedAt?: Date | null;
  result?: string | null;
  failureReason?: string | null;
  createdAt: Date;
}
