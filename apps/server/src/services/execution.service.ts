// import { randomUUID } from "node:crypto";

// import { getApprovalRequest } from "./approval.service.js";
// import { recordAuditEvent } from "./audit.service.js";
// import {
//   createExecutionRecord,
//   getExecutionByRequestId,
//   updateExecutionRecord,
// } from "./execution.repository.js";
// import type {
//   ExecutionOperationType,
//   ExecutionRecord,
// } from "../types/execution.js";

// type ApprovalDetails = Record<string, unknown>;

// type SimulatedExecutionResult =
//   | {
//       operationType: "CREATE_DEPLOYMENT";
//       serviceName: string;
//       version: string;
//       environment: "development" | "staging" | "production";
//       result: "simulated_deployment_succeeded";
//     }
//   | {
//       operationType: "RESTART_SERVICE";
//       serviceName: string;
//       result: "simulated_restart_succeeded";
//     }
//   | {
//       operationType: "ROLLBACK_DEPLOYMENT";
//       serviceName: string;
//       targetVersion: string;
//       result: "simulated_rollback_succeeded";
//     };

// export class ExecutionRequestError extends Error {
//   constructor(message: string) {
//     super(message);
//     this.name = "ExecutionRequestError";
//   }
// }

// /**
//  * Starts one approved request. The unique request ID constraint is the final
//  * arbiter when multiple callers race; duplicate callers receive that record.
//  */
// export async function executeApprovedRequest(
//   requestId: string,
//   actorSource = "rest-api"
// ): Promise<ExecutionRecord> {
//   const approval = getApprovalRequest(requestId);
//   if (!approval) {
//     throw new ExecutionRequestError("Approval request not found");
//   }

//   const auditContext = {
//     approvalId: requestId,
//     operationType: approval.action,
//     actor: actorSource,
//   };
//   recordAuditEvent({
//     ...auditContext,
//     eventType: "EXECUTION_REQUESTED",
//     metadata: { source: actorSource },
//   });

//   const existing = getExecutionByRequestId(requestId);
//   if (existing) {
//     recordAuditEvent({
//       ...auditContext,
//       executionId: existing.id,
//       operationType: existing.operationType,
//       eventType: "EXECUTION_DUPLICATE_BLOCKED",
//       metadata: { existingStatus: existing.status },
//     });
//     return existing;
//   }

//   if (approval.status !== "APPROVED") {
//     recordAuditEvent({
//       ...auditContext,
//       eventType: "EXECUTION_REJECTED_UNAPPROVED",
//       metadata: { approvalStatus: approval.status },
//     });
//     throw new ExecutionRequestError("Approval request is not approved");
//   }

//   let operationType: ExecutionOperationType;
//   let details: ApprovalDetails;
//   try {
//     operationType = parseOperationType(approval.action);
//     details = parseAndValidateDetails(operationType, approval.details);
//   } catch (error) {
//     recordAuditEvent({
//       ...auditContext,
//       eventType: "EXECUTION_FAILED",
//       metadata: {
//         reason: error instanceof Error ? error.message : "Invalid execution request",
//       },
//     });
//     throw error;
//   }
//   const startedAt = new Date();
//   const candidateExecutionId = randomUUID();

//   // This insert persists RUNNING before any simulated operation is processed.
//   const execution = createExecutionRecord({
//     id: candidateExecutionId,
//     requestId,
//     operationType,
//     status: "RUNNING",
//     startedAt,
//     createdAt: startedAt,
//   });

//   if (!execution) {
//     throw new Error("Unable to create or load execution record");
//   }

//   // A concurrent caller may have won the unique insert. Never schedule its work.
//   // The persisted ID tells us whether this invocation inserted the row. If the
//   // insert conflicted, createExecutionRecord returns the winner's different ID.
//   if (execution.id !== candidateExecutionId) {
//     recordAuditEvent({
//       ...auditContext,
//       executionId: execution.id,
//       operationType: execution.operationType,
//       eventType: "EXECUTION_DUPLICATE_BLOCKED",
//       metadata: { existingStatus: execution.status },
//     });
//     return execution;
//   }

//   setImmediate(() => {
//     void processExecution(execution.id, operationType, details);
//   });

//   return execution;
// }

// function parseOperationType(action: string): ExecutionOperationType {
//   if (
//     action === "CREATE_DEPLOYMENT" ||
//     action === "RESTART_SERVICE" ||
//     action === "ROLLBACK_DEPLOYMENT"
//   ) {
//     return action;
//   }

//   throw new ExecutionRequestError(`Unsupported operation type: ${action}`);
// }

// function parseAndValidateDetails(
//   operationType: ExecutionOperationType,
//   serializedDetails: string
// ): ApprovalDetails {
//   let parsed: unknown;
//   try {
//     parsed = JSON.parse(serializedDetails);
//   } catch {
//     throw new ExecutionRequestError("Approval request details are invalid JSON");
//   }

//   if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
//     throw new ExecutionRequestError("Approval request details must be an object");
//   }

//   const details = parsed as ApprovalDetails;
//   requireString(details, "serviceName");

//   if (operationType === "CREATE_DEPLOYMENT") {
//     requireString(details, "version");
//     const environment = requireString(details, "environment");
//     if (!["development", "staging", "production"].includes(environment)) {
//       throw new ExecutionRequestError("Deployment environment is invalid");
//     }
//   } else if (operationType === "ROLLBACK_DEPLOYMENT") {
//     requireString(details, "targetVersion");
//   }

//   return details;
// }

// function requireString(details: ApprovalDetails, key: string): string {
//   const value = details[key];
//   if (typeof value !== "string" || value.trim().length === 0) {
//     throw new ExecutionRequestError(`Approval request is missing ${key}`);
//   }
//   return value.trim();
// }

// async function processExecution(
//   executionId: string,
//   operationType: ExecutionOperationType,
//   details: ApprovalDetails
// ): Promise<void> {
//   try {
//     const result = await simulateOperation(operationType, details);
//     const updated = updateExecutionRecord(executionId, {
//       status: "SUCCEEDED",
//       completedAt: new Date(),
//       result: JSON.stringify(result),
//       failureReason: null,
//     });

//     if (!updated) {
//       throw new Error("Execution record disappeared before success was saved");
//     }
//   } catch (error) {
//     const failureReason = error instanceof Error
//       ? error.message
//       : "Unknown execution failure";

//     try {
//       const updated = updateExecutionRecord(executionId, {
//         status: "FAILED",
//         completedAt: new Date(),
//         result: null,
//         failureReason,
//       });
//       if (!updated) {
//         console.error(`Could not persist failure for execution ${executionId}`);
//       }
//     } catch (persistenceError) {
//       // Keep the server alive and never claim success when persistence failed.
//       console.error(`Could not persist failure for execution ${executionId}:`, persistenceError);
//     }
//   }
// }

// async function simulateOperation(
//   operationType: ExecutionOperationType,
//   details: ApprovalDetails
// ): Promise<SimulatedExecutionResult> {
//   // Yield asynchronously to model work while keeping all operations simulated.
//   await new Promise<void>((resolve) => setImmediate(resolve));
//   const serviceName = requireString(details, "serviceName");

//   switch (operationType) {
//     case "CREATE_DEPLOYMENT": {
//       const environment = requireString(details, "environment");
//       return {
//         operationType,
//         serviceName,
//         version: requireString(details, "version"),
//         environment: environment as "development" | "staging" | "production",
//         result: "simulated_deployment_succeeded",
//       };
//     }
//     case "RESTART_SERVICE":
//       return {
//         operationType,
//         serviceName,
//         result: "simulated_restart_succeeded",
//       };
//     case "ROLLBACK_DEPLOYMENT":
//       return {
//         operationType,
//         serviceName,
//         targetVersion: requireString(details, "targetVersion"),
//         result: "simulated_rollback_succeeded",
//       };
//   }
// }
import { randomUUID } from "node:crypto";

import { db } from "../database/db.js";
type AppDatabase = typeof db;

import { getApprovalRequest } from "./approval.service.js";
import { recordAuditEvent } from "./audit.service.js";
import {
  createExecutionRecord,
  getExecutionByRequestId,
  updateExecutionRecord,
} from "./execution.repository.js";

import type {
  ExecutionOperationType,
  ExecutionRecord,
} from "../types/execution.js";

type ApprovalDetails = Record<string, unknown>;

type SimulatedExecutionResult =
  | {
      operationType: "CREATE_DEPLOYMENT";
      serviceName: string;
      version: string;
      environment: "development" | "staging" | "production";
      result: "simulated_deployment_succeeded";
    }
  | {
      operationType: "RESTART_SERVICE";
      serviceName: string;
      result: "simulated_restart_succeeded";
    }
  | {
      operationType: "ROLLBACK_DEPLOYMENT";
      serviceName: string;
      targetVersion: string;
      result: "simulated_rollback_succeeded";
    };

export class ExecutionRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExecutionRequestError";
  }
}

/**
 * Starts one approved request.
 * The unique request ID constraint prevents duplicate execution.
 */
export async function executeApprovedRequest(
  requestId: string,
  actorSource = "rest-api",
  database: AppDatabase = db
): Promise<ExecutionRecord> {
  const approval = getApprovalRequest(requestId, database);

  if (!approval) {
    throw new ExecutionRequestError("Approval request not found");
  }

  const auditContext = {
    approvalId: requestId,
    operationType: approval.action,
    actor: actorSource,
  };

  recordAuditEvent({
    ...auditContext,
    eventType: "EXECUTION_REQUESTED",
    metadata: { source: actorSource },
  }, undefined, database);

  const existing = getExecutionByRequestId(requestId, database);

  if (existing) {
    recordAuditEvent({
      ...auditContext,
      executionId: existing.id,
      operationType: existing.operationType,
      eventType: "EXECUTION_DUPLICATE_BLOCKED",
      metadata: { existingStatus: existing.status },
    }, undefined, database);

    return existing;
  }

  if (approval.status !== "APPROVED") {
    recordAuditEvent({
      ...auditContext,
      eventType: "EXECUTION_REJECTED_UNAPPROVED",
      metadata: { approvalStatus: approval.status },
    }, undefined, database);

    throw new ExecutionRequestError("Approval request is not approved");
  }

  let operationType: ExecutionOperationType;
  let details: ApprovalDetails;

  try {
    operationType = parseOperationType(approval.action);
    details = parseAndValidateDetails(operationType, approval.details);
  } catch (error) {
    recordAuditEvent({
      ...auditContext,
      eventType: "EXECUTION_FAILED",
      metadata: {
        reason: error instanceof Error
          ? error.message
          : "Invalid execution request",
      },
    }, undefined, database);

    throw error;
  }

  const startedAt = new Date();
  const candidateExecutionId = randomUUID();

  const execution = createExecutionRecord({
    id: candidateExecutionId,
    requestId,
    operationType,
    status: "RUNNING",
    startedAt,
    createdAt: startedAt,
  }, database);

  if (!execution) {
    throw new Error("Unable to create or load execution record");
  }

  if (execution.id !== candidateExecutionId) {
    recordAuditEvent({
      ...auditContext,
      executionId: execution.id,
      operationType: execution.operationType,
      eventType: "EXECUTION_DUPLICATE_BLOCKED",
      metadata: { existingStatus: execution.status },
    }, undefined, database);

    return execution;
  }

  setImmediate(() => {
    void processExecution(
      execution.id,
      operationType,
      details,
      database
    );
  });

  return execution;
}

function parseOperationType(action: string): ExecutionOperationType {
  if (
    action === "CREATE_DEPLOYMENT" ||
    action === "RESTART_SERVICE" ||
    action === "ROLLBACK_DEPLOYMENT"
  ) {
    return action;
  }

  throw new ExecutionRequestError(
    `Unsupported operation type: ${action}`
  );
}

function parseAndValidateDetails(
  operationType: ExecutionOperationType,
  serializedDetails: string
): ApprovalDetails {
  let parsed: unknown;

  try {
    parsed = JSON.parse(serializedDetails);
  } catch {
    throw new ExecutionRequestError(
      "Approval request details are invalid JSON"
    );
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed)
  ) {
    throw new ExecutionRequestError(
      "Approval request details must be an object"
    );
  }

  const details = parsed as ApprovalDetails;
  requireString(details, "serviceName");

  if (operationType === "CREATE_DEPLOYMENT") {
    requireString(details, "version");

    const environment = requireString(details, "environment");

    if (
      !["development", "staging", "production"].includes(environment)
    ) {
      throw new ExecutionRequestError(
        "Deployment environment is invalid"
      );
    }
  } else if (operationType === "ROLLBACK_DEPLOYMENT") {
    requireString(details, "targetVersion");
  }

  return details;
}

function requireString(
  details: ApprovalDetails,
  key: string
): string {
  const value = details[key];

  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    throw new ExecutionRequestError(
      `Approval request is missing ${key}`
    );
  }

  return value.trim();
}

async function processExecution(
  executionId: string,
  operationType: ExecutionOperationType,
  details: ApprovalDetails,
  database: AppDatabase
): Promise<void> {
  try {
    const result = await simulateOperation(operationType, details);

    const updated = updateExecutionRecord(executionId, {
      status: "SUCCEEDED",
      completedAt: new Date(),
      result: JSON.stringify(result),
      failureReason: null,
    }, database);

    if (!updated) {
      throw new Error(
        "Execution record disappeared before success was saved"
      );
    }
  } catch (error) {
    const failureReason = error instanceof Error
      ? error.message
      : "Unknown execution failure";

    try {
      const updated = updateExecutionRecord(executionId, {
        status: "FAILED",
        completedAt: new Date(),
        result: null,
        failureReason,
      }, database);

      if (!updated) {
        console.error(
          `Could not persist failure for execution ${executionId}`
        );
      }
    } catch (persistenceError) {
      console.error(
        `Could not persist failure for execution ${executionId}:`,
        persistenceError
      );
    }
  }
}

async function simulateOperation(
  operationType: ExecutionOperationType,
  details: ApprovalDetails
): Promise<SimulatedExecutionResult> {
  await new Promise<void>((resolve) => setImmediate(resolve));

  const serviceName = requireString(details, "serviceName");

  switch (operationType) {
    case "CREATE_DEPLOYMENT": {
      const environment = requireString(details, "environment");

      return {
        operationType,
        serviceName,
        version: requireString(details, "version"),
        environment: environment as
          "development" | "staging" | "production",
        result: "simulated_deployment_succeeded",
      };
    }

    case "RESTART_SERVICE":
      return {
        operationType,
        serviceName,
        result: "simulated_restart_succeeded",
      };

    case "ROLLBACK_DEPLOYMENT":
      return {
        operationType,
        serviceName,
        targetVersion: requireString(details, "targetVersion"),
        result: "simulated_rollback_succeeded",
      };
  }
}
