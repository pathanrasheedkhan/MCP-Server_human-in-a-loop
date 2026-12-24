import { afterAll, beforeAll, afterEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";

import { createApp } from "./app.js";
import { createApprovalRequest } from "../../services/approval.service.js";
import { testDb } from "../../database/test-db.js";
import { approvals, auditLogs, executions } from "../../database/schema.js";

describe("Approval API Security", () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createApp(testDb);
    server = app.listen(0, "127.0.0.1");

    await new Promise<void>((resolve) => {
      server.once("listening", resolve);
    });

    const address = server.address();

    if (!address || typeof address === "string") {
      throw new Error("Could not determine test server address");
    }

    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  });

  afterEach(() => {
    delete process.env.SECUREOPS_REVIEWER_ID;
    testDb.delete(auditLogs).run();
    testDb.delete(executions).run();
    testDb.delete(approvals).run();
  });

  it("should reject decisions when reviewer identity is not configured", async () => {
    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      { serviceName: "payment-api", version: "2.0.0", environment: "staging" }, testDb
    );

    const response = await fetch(
      `${baseUrl}/api/approvals/${request.id}/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "APPROVED",
          reason: "Approved after review",
        }),
      }
    );

    expect(response.status).toBe(503);
  });

  it("should reject a client-supplied reviewer identity", async () => {
    process.env.SECUREOPS_REVIEWER_ID = "configured-reviewer";

    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      { serviceName: "payment-api", version: "2.0.0", environment: "staging" }, testDb
    );

    const response = await fetch(
      `${baseUrl}/api/approvals/${request.id}/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "APPROVED",
          reviewerId: "fake-admin",
          reason: "Approved after review",
        }),
      }
    );

    expect(response.status).toBe(400);
  });

  it("should use the server-configured reviewer identity", async () => {
    process.env.SECUREOPS_REVIEWER_ID = "trusted-reviewer";

    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      { serviceName: "payment-api", version: "2.0.0", environment: "staging" }, testDb
    );

    const response = await fetch(
      `${baseUrl}/api/approvals/${request.id}/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "APPROVED",
          reason: "Approved after review",
        }),
      }
    );

    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.approval.decidedBy).toBe("trusted-reviewer");
  });
});
