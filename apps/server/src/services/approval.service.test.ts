import { describe, it, expect, beforeEach } from "vitest";

import {
  createApprovalRequest,
  getApprovalRequest,
  decideApprovalRequest,
} from "./approval.service.js";

import { testDb } from "../database/test-db.js";
import {
  approvals,
  auditLogs,
} from "../database/schema.js";

beforeEach(() => {
  testDb.delete(auditLogs).run();
  testDb.delete(approvals).run();
});

describe("Approval Service", () => {
  it("should create a request with PENDING status", () => {
    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      {
        serviceName: "payment-api",
        version: "2.0.0",
        environment: "staging",
      },
      testDb
    );

    expect(request.status).toBe("PENDING");

    const saved = getApprovalRequest(request.id, testDb);

    expect(saved).toBeDefined();
    expect(saved?.id).toBe(request.id);
  });

  it("should approve a pending request", () => {
    const request = createApprovalRequest(
      "RESTART_SERVICE",
      { serviceName: "payment-api" },
      testDb
    );

    const updated = decideApprovalRequest(
      request.id,
      "APPROVED",
      "test-reviewer",
      "Approved for testing",
      testDb
    );

    expect(updated.status).toBe("APPROVED");
    expect(updated.decidedBy).toBe("test-reviewer");
    expect(updated.decisionReason).toBe("Approved for testing");
  });

  it("should reject a pending request", () => {
    const request = createApprovalRequest(
      "ROLLBACK_DEPLOYMENT",
      { serviceName: "payment-api", targetVersion: "1.0.0" },
      testDb
    );

    const updated = decideApprovalRequest(
      request.id,
      "REJECTED",
      "test-reviewer",
      "Not permitted",
      testDb
    );

    expect(updated.status).toBe("REJECTED");
    expect(updated.decisionReason).toBe("Not permitted");
  });

  it("should prevent a second decision on an already decided request", () => {
    const request = createApprovalRequest(
      "RESTART_SERVICE",
      { serviceName: "payment-api" },
      testDb
    );

    decideApprovalRequest(
      request.id,
      "APPROVED",
      "test-reviewer",
      "Approved",
      testDb
    );

    expect(() =>
      decideApprovalRequest(
        request.id,
        "REJECTED",
        "another-reviewer",
        "Trying to change decision",
        testDb
      )
    ).toThrow("Request has already been decided: APPROVED");
  });

  it("should reject decisions for nonexistent requests", () => {
    expect(() =>
      decideApprovalRequest(
        "nonexistent-request-id",
        "APPROVED",
        "test-reviewer",
        "Testing missing request",
        testDb
      )
    ).toThrow("Approval request not found");
  });

  it("should create an audit log when an approval request is created", () => {
    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      {
        serviceName: "payment-api",
        version: "2.0.0",
      },
      testDb
    );

    const logs = testDb
      .select()
      .from(auditLogs)
      .all();

    expect(logs).toHaveLength(1);
    expect(logs[0].approvalId).toBe(request.id);
    expect(logs[0].eventType).toBe("REQUEST_CREATED");
    expect(logs[0].actor).toBe("ai-agent");
  });

  it("should create an audit log when a request is approved", () => {
    const request = createApprovalRequest(
      "RESTART_SERVICE",
      { serviceName: "payment-api" },
      testDb
    );

    decideApprovalRequest(
      request.id,
      "APPROVED",
      "test-reviewer",
      "Approved for testing",
      testDb
    );

    const logs = testDb
      .select()
      .from(auditLogs)
      .all();

    expect(logs).toHaveLength(2);

    const approvalLog = logs.find(
      (log) => log.eventType === "REQUEST_APPROVED"
    );

    expect(approvalLog).toBeDefined();
    expect(approvalLog?.approvalId).toBe(request.id);
    expect(approvalLog?.actor).toBe("test-reviewer");
  });
});
