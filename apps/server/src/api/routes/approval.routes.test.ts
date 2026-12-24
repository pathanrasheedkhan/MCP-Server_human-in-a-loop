import { afterAll, beforeAll, afterEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";

import { createApp } from "./app.js";
import { createApprovalRequest } from "../../services/approval.service.js";
import { testDb } from "../../database/test-db.js";
import { approvals, auditLogs, executions } from "../../database/schema.js";

describe("Approval API Security", () => {
  let server: Server;
  let baseUrl: string;
  let authCookie = "";
  let csrfToken = "";
  const apiFetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers); headers.set("Cookie", authCookie);
    headers.set("Origin", "http://localhost:5173");
    if ((init?.method ?? "GET").toUpperCase() === "POST") headers.set("X-CSRF-Token", csrfToken);
    return fetch(input, { ...init, headers });
  };

  beforeAll(async () => {
    process.env.SECUREOPS_AUTH_SECRET = "test-only-secret-with-more-than-32-characters";
    process.env.SECUREOPS_REVIEWER_ID = "trusted-reviewer";
    process.env.SECUREOPS_REVIEWER_PASSWORD = "correct-test-password-16";
    process.env.NODE_ENV = "test";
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
    const login = await fetch(`${baseUrl}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" }, body: JSON.stringify({ username: "trusted-reviewer", password: "correct-test-password-16" }) });
    authCookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
    csrfToken = (await login.json()).csrfToken;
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
    process.env.SECUREOPS_REVIEWER_ID = "trusted-reviewer";
    testDb.delete(auditLogs).run();
    testDb.delete(executions).run();
    testDb.delete(approvals).run();
  });

  it("should reject unauthenticated approval decisions", async () => {
    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      { serviceName: "payment-api", version: "2.0.0", environment: "staging" }, testDb
    );

    const response = await fetch(
      `${baseUrl}/api/approvals/${request.id}/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
        body: JSON.stringify({
          decision: "APPROVED",
          reason: "Approved after review",
        }),
      }
    );

    expect(response.status).toBe(401);
  });

  it("should reject a client-supplied reviewer identity", async () => {

    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      { serviceName: "payment-api", version: "2.0.0", environment: "staging" }, testDb
    );

    const response = await apiFetch(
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

    const request = createApprovalRequest(
      "CREATE_DEPLOYMENT",
      { serviceName: "payment-api", version: "2.0.0", environment: "staging" }, testDb
    );

    const response = await apiFetch(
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
