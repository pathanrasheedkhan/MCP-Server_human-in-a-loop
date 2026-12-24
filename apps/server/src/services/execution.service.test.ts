
import {
  createExecutionRecord,
  getExecutionByRequestId,
  updateExecutionRecord,
} from "./execution.repository.js";

import { testSqlite } from "../database/test-db.js";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createApprovalRequest,
  decideApprovalRequest,
} from "./approval.service.js";

import {
  executeApprovedRequest,
  ExecutionRequestError,
} from "./execution.service.js";

import { testDb } from "../database/test-db.js";
import {
  approvals,
  auditLogs,
  executions,
} from "../database/schema.js";

// async function createApprovedRequest(
//   details: Record<string, string>
// ) {
//   const request = createApprovalRequest(
//     "CREATE_DEPLOYMENT",
//     details,
//     testDb
//   );

async function createApprovedRequest(
  details: Record<string, string>,
  action:
    | "CREATE_DEPLOYMENT"
    | "RESTART_SERVICE"
    | "ROLLBACK_DEPLOYMENT" = "CREATE_DEPLOYMENT"
) {
  const request = createApprovalRequest(
    action,
    details,
    testDb
  );

  decideApprovalRequest(
    request.id,
    "APPROVED",
    "test-reviewer",
    "Approved for automated testing",
    testDb
  );

  return request;
}

async function waitForExecutionCompletion(requestId: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const execution = getExecutionByRequestId(
      requestId,
      testDb
    );

    if (execution && execution.status !== "RUNNING") {
      return execution;
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  throw new Error("Execution did not finish within the expected time");
}

describe("Execution Service", () => {
  beforeEach(() => {
    testDb.delete(auditLogs).run();
    testDb.delete(executions).run();
    testDb.delete(approvals).run();
  });

  it("should reject execution of a pending approval", async () => {
    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      {
        serviceName: "payment-api",
        version: "2.0.0",
        environment: "staging",
      },
      testDb
    );

    await expect(
      executeApprovedRequest(request.id, "test", testDb)
    ).rejects.toThrow(ExecutionRequestError);

    expect(
      getExecutionByRequestId(request.id, testDb)
    ).toBeUndefined();
  });

  it("should reject execution of a rejected approval", async () => {
    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      {
        serviceName: "payment-api",
        version: "2.0.0",
        environment: "staging",
      },
      testDb
    );

    decideApprovalRequest(
      request.id,
      "REJECTED",
      "test-reviewer",
      "Rejected for testing",
      testDb
    );

    await expect(
      executeApprovedRequest(request.id, "test", testDb)
    ).rejects.toThrow("Approval request is not approved");

    expect(
      getExecutionByRequestId(request.id, testDb)
    ).toBeUndefined();
  });

  it("should execute an approved deployment successfully", async () => {
    const request = await createApprovedRequest({
      serviceName: "payment-api",
      version: "2.0.0",
      environment: "staging",
    });

    const started = await executeApprovedRequest(
      request.id,
      "test",
      testDb
    );

    expect(started.status).toBe("RUNNING");

    const completed = await waitForExecutionCompletion(request.id);

    expect(completed.status).toBe("SUCCEEDED");

    expect(JSON.parse(completed.result ?? "{}")).toMatchObject({
      operationType: "CREATE_DEPLOYMENT",
      serviceName: "payment-api",
      version: "2.0.0",
      environment: "staging",
      result: "simulated_deployment_succeeded",
    });

    expect(completed.failureReason).toBeNull();
  });

  it("should prevent duplicate execution of the same request", async () => {
    const request = await createApprovedRequest({
      serviceName: "payment-api",
      version: "2.0.0",
      environment: "staging",
    });

    const first = await executeApprovedRequest(
      request.id,
      "test",
      testDb
    );

    const second = await executeApprovedRequest(
      request.id,
      "test",
      testDb
    );

    expect(second.id).toBe(first.id);

    const completed = await waitForExecutionCompletion(request.id);

    expect(completed.status).toBe("SUCCEEDED");

    const records = testDb.select()
      .from(executions)
      .all();

    expect(records).toHaveLength(1);

    const logs = testDb.select()
      .from(auditLogs)
      .all();

    expect(
      logs.some(log => log.eventType === "EXECUTION_DUPLICATE_BLOCKED")
    ).toBe(true);
  });

  it("should reject invalid deployment details", async () => {
    const request = await createApprovedRequest({
      serviceName: "payment-api",
      version: "",
      environment: "staging",
    });

    await expect(
      executeApprovedRequest(request.id, "test", testDb)
    ).rejects.toThrow("Approval request is missing version");

    expect(
      getExecutionByRequestId(request.id, testDb)
    ).toBeUndefined();
  });

it("should prevent duplicate records when execution requests arrive simultaneously", async () => {
  const request = await createApprovedRequest({
    serviceName: "payment-api",
    version: "3.0.0",
    environment: "production",
  });

  const [first, second] = await Promise.all([
    executeApprovedRequest(request.id, "test-client-1", testDb),
    executeApprovedRequest(request.id, "test-client-2", testDb),
  ]);

  expect(first.id).toBe(second.id);

  const records = testDb.select()
    .from(executions)
    .all();

  expect(records).toHaveLength(1);

  const completed = await waitForExecutionCompletion(request.id);

  expect(completed.status).toBe("SUCCEEDED");
});

it("should reject duplicate execution records at database level", async () => {
  const request = await createApprovedRequest({
    serviceName: "payment-api",
    version: "2.0.0",
    environment: "staging",
  });

  const first = await executeApprovedRequest(
    request.id,
    "test",
    testDb
  );

  expect(() => {
    testDb.insert(executions).values({
      id: "duplicate-execution-id",
      requestId: request.id,
      operationType: "CREATE_DEPLOYMENT",
      status: "RUNNING",
      startedAt: new Date(),
      createdAt: new Date(),
    }).run();
  }).toThrow();

  await waitForExecutionCompletion(request.id);

  expect(first.id).not.toBe("duplicate-execution-id");
});

it("should reject execution records with nonexistent approval IDs", () => {
  expect(() => {
    testDb.insert(executions).values({
      id: "invalid-execution-id",
      requestId: "nonexistent-approval",
      operationType: "CREATE_DEPLOYMENT",
      status: "RUNNING",
      startedAt: new Date(),
      createdAt: new Date(),
    }).run();
  }).toThrow();
});

it("should reject invalid execution statuses", async () => {
  const request = await createApprovedRequest({
    serviceName: "payment-api",
    version: "2.0.0",
    environment: "staging",
  });

  expect(() => {
    testDb.insert(executions).values({
      id: "invalid-status-execution",
      requestId: request.id,
      operationType: "CREATE_DEPLOYMENT",
      status: "INVALID" as "RUNNING",
      startedAt: new Date(),
      createdAt: new Date(),
    }).run();
  }).toThrow();
});

it("should not allow an execution to transition out of a terminal state", async () => {
  const request = await createApprovedRequest({
    serviceName: "payment-api",
    version: "2.0.0",
    environment: "staging",
  });
  const started = await executeApprovedRequest(request.id, "test", testDb);
  const completed = await waitForExecutionCompletion(request.id);
  expect(completed.status).toBe("SUCCEEDED");

  const changed = updateExecutionRecord(started.id, {
    status: "FAILED",
    completedAt: new Date(),
    failureReason: "late failure",
  }, testDb);

  expect(changed).toBeUndefined();
  expect(getExecutionByRequestId(request.id, testDb)?.status).toBe("SUCCEEDED");
});


it("should execute an approved service restart successfully", async () => {
  const request = await createApprovedRequest(
    {
      serviceName: "payment-api",
      reason: "Restart required after configuration update",
    },
    "RESTART_SERVICE"
  );

  const started = await executeApprovedRequest(
    request.id,
    "test",
    testDb
  );

  expect(started.status).toBe("RUNNING");

  const completed = await waitForExecutionCompletion(request.id);

  expect(completed.status).toBe("SUCCEEDED");

  expect(JSON.parse(completed.result ?? "{}")).toMatchObject({
    operationType: "RESTART_SERVICE",
    serviceName: "payment-api",
    result: "simulated_restart_succeeded",
  });

  expect(completed.failureReason).toBeNull();
});

it("should execute an approved deployment rollback successfully", async () => {
  const request = await createApprovedRequest(
    {
      serviceName: "payment-api",
      targetVersion: "1.0.0",
      reason: "Rollback required due to production deployment failure",
    },
    "ROLLBACK_DEPLOYMENT"
  );

  const started = await executeApprovedRequest(
    request.id,
    "test",
    testDb
  );

  expect(started.status).toBe("RUNNING");

  const completed = await waitForExecutionCompletion(request.id);

  expect(completed.status).toBe("SUCCEEDED");

  expect(JSON.parse(completed.result ?? "{}")).toMatchObject({
    operationType: "ROLLBACK_DEPLOYMENT",
    serviceName: "payment-api",
    targetVersion: "1.0.0",
    result: "simulated_rollback_succeeded",
  });

  expect(completed.failureReason).toBeNull();
});

it("should reject approval details containing invalid JSON", async () => {
  const request = createApprovalRequest(
    "CREATE_DEPLOYMENT",
    {
      serviceName: "payment-api",
      version: "2.0.0",
      environment: "staging",
    },
    testDb
  );

  // Simulate corrupted data stored in the database.
  testDb.update(approvals)
    .set({ details: "{invalid-json" })
    .where((await import("drizzle-orm")).eq(approvals.id, request.id))
    .run();

  decideApprovalRequest(
    request.id,
    "APPROVED",
    "test-reviewer",
    "Approved for testing",
    testDb
  );

  await expect(
    executeApprovedRequest(request.id, "test", testDb)
  ).rejects.toThrow("Approval request details are invalid JSON");

  expect(
    getExecutionByRequestId(request.id, testDb)
  ).toBeUndefined();
});

it("should reject unsupported operation types", async () => {
  const request = createApprovalRequest(
    "CREATE_DEPLOYMENT",
    {
      serviceName: "payment-api",
    },
    testDb
  );

  // Simulate an unsupported operation stored by legacy or corrupted data.
  testDb.update(approvals)
    .set({ action: "UNKNOWN_OPERATION" })
    .where((await import("drizzle-orm")).eq(approvals.id, request.id))
    .run();

  decideApprovalRequest(
    request.id,
    "APPROVED",
    "test-reviewer",
    "Approved for testing",
    testDb
  );

  await expect(
    executeApprovedRequest(request.id, "test", testDb)
  ).rejects.toThrow("Unsupported operation type: UNKNOWN_OPERATION");

  expect(
    getExecutionByRequestId(request.id, testDb)
  ).toBeUndefined();
});

it("should roll back execution creation when its audit event cannot be inserted", async () => {
  const request = await createApprovedRequest({
    serviceName: "payment-api",
    version: "2.0.0",
    environment: "staging",
  });

  // Force SQLite to reject the EXECUTION_STARTED audit event.
  testSqlite.exec(`
    CREATE TRIGGER fail_execution_started_audit
    BEFORE INSERT ON audit_logs
    WHEN NEW.event_type = 'EXECUTION_STARTED'
    BEGIN
      SELECT RAISE(ABORT, 'forced audit insertion failure');
    END;
  `);

  try {
    expect(() => {
      createExecutionRecord(
        {
          id: "transaction-test-execution",
          requestId: request.id,
          operationType: "CREATE_DEPLOYMENT",
          status: "RUNNING",
          startedAt: new Date(),
          createdAt: new Date(),
        },
        testDb
      );
    }).toThrow("forced audit insertion failure");
  } finally {
    testSqlite.exec(
      "DROP TRIGGER IF EXISTS fail_execution_started_audit;"
    );
  }

  // The execution row must also be rolled back.
  expect(
    getExecutionByRequestId(request.id, testDb)
  ).toBeUndefined();

  // No partial EXECUTION_STARTED audit event should remain.
  const startedEvents = testDb
    .select()
    .from(auditLogs)
    .all()
    .filter(
      (log) =>
        log.eventType === "EXECUTION_STARTED" &&
        log.approvalId === request.id
    );

  expect(startedEvents).toHaveLength(0);
});

it("should roll back execution completion when its audit event cannot be inserted", async () => {
  const request = await createApprovedRequest({
    serviceName: "payment-api",
    version: "2.0.0",
    environment: "staging",
  });

  const execution = createExecutionRecord(
    {
      id: "completion-transaction-test",
      requestId: request.id,
      operationType: "CREATE_DEPLOYMENT",
      status: "RUNNING",
      startedAt: new Date(),
      createdAt: new Date(),
    },
    testDb
  );

  if (!execution) {
    throw new Error("Failed to create execution record");
  }

  testSqlite.exec(`
    CREATE TRIGGER fail_execution_succeeded_audit
    BEFORE INSERT ON audit_logs
    WHEN NEW.event_type = 'EXECUTION_SUCCEEDED'
    BEGIN
      SELECT RAISE(ABORT, 'forced completion audit failure');
    END;
  `);

  try {
    expect(() => {
      updateExecutionRecord(
        execution.id,
        {
          status: "SUCCEEDED",
          completedAt: new Date(),
          result: JSON.stringify({ message: "Deployment completed" }),
          failureReason: null,
        },
        testDb
      );
    }).toThrow("forced completion audit failure");
  } finally {
    testSqlite.exec(
      "DROP TRIGGER IF EXISTS fail_execution_succeeded_audit;"
    );
  }

  const storedExecution = getExecutionByRequestId(
    request.id,
    testDb
  );

  expect(storedExecution?.status).toBe("RUNNING");

  const successEvents = testDb
    .select()
    .from(auditLogs)
    .all()
    .filter(
      (log) =>
        log.eventType === "EXECUTION_SUCCEEDED" &&
        log.approvalId === request.id
    );

  expect(successEvents).toHaveLength(0);
});

});
