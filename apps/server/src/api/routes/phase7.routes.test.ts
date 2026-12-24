import type { Server } from "node:http";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { testDb } from "../../database/test-db.js";
import { approvals, auditLogs, executions } from "../../database/schema.js";
import { createApprovalRequest } from "../../services/approval.service.js";
import { getExecutionByRequestId } from "../../services/execution.repository.js";
import { setReviewerSession } from "../middleware/reviewer-auth.js";
import type { Response } from "express";

describe("Phase 7 REST API and workflows", () => {
  let server: Server;
  let baseUrl: string;
  let authCookie = "";
  let csrfToken = "";

  const apiFetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set("Cookie", authCookie);
    headers.set("Origin", "http://localhost:5173");
    if (["POST", "PUT", "PATCH", "DELETE"].includes((init?.method ?? "GET").toUpperCase()) && csrfToken) headers.set("X-CSRF-Token", csrfToken);
    return fetch(input, { ...init, headers });
  };

  beforeAll(async () => {
    process.env.SECUREOPS_AUTH_SECRET = "test-only-secret-with-more-than-32-characters";
    process.env.SECUREOPS_REVIEWER_ID = "configured-reviewer";
    process.env.SECUREOPS_REVIEWER_PASSWORD = "correct-test-password-16";
    process.env.NODE_ENV = "test";
    server = createApp(testDb).listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
    const loginResponse = await fetch(`${baseUrl}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" }, body: JSON.stringify({ username: "configured-reviewer", password: "correct-test-password-16" }) });
    authCookie = loginResponse.headers.get("set-cookie")?.split(";")[0] ?? "";
    csrfToken = (await loginResponse.json()).csrfToken;
    if (!authCookie) throw new Error("Test reviewer login failed");
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  afterEach(() => {
    process.env.SECUREOPS_REVIEWER_ID = "configured-reviewer";
    testDb.delete(auditLogs).run();
    testDb.delete(executions).run();
    testDb.delete(approvals).run();
  });

  const create = (action = "CREATE_DEPLOYMENT", details: Record<string, string> = {
    serviceName: "payment-api", version: "2.1.0", environment: "staging",
  }) => createApprovalRequest(action as "CREATE_DEPLOYMENT", details, testDb);

  const decide = (id: string, decision = "APPROVED", extra: object = {}) => {
    return apiFetch(`${baseUrl}/api/approvals/${id}/decision`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reason: "Reviewed for test workflow", ...extra }),
    });
  };

  const waitForCompletion = async (requestId: string) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const row = getExecutionByRequestId(requestId, testDb);
      if (row && row.status !== "RUNNING") return row;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    throw new Error("Execution did not complete");
  };

  it("keeps health public and rejects unauthenticated sensitive reads and invalid credentials", async () => {
    expect((await fetch(`${baseUrl}/health`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/approvals`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/executions`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/requests/00000000-0000-4000-8000-000000000000/execution`)).status).toBe(401);
    const invalidLogin = await fetch(`${baseUrl}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" }, body: JSON.stringify({ username: "configured-reviewer", password: "wrong-password" }) });
    expect(invalidLogin.status).toBe(401);
  });

  it("forbids an authenticated session that is not the configured reviewer", async () => {
    let signedCookie = "";
    setReviewerSession({ cookie: (_name: string, value: string) => { signedCookie = value; } } as unknown as Response, { id: "other-account" }, testDb);
    const response = await fetch(`${baseUrl}/api/approvals`, { headers: { Cookie: `secureops_reviewer=${signedCookie}` } });
    expect(response.status).toBe(403);
  });

  it("creates, retrieves and lists approval requests with audit history", async () => {
    const response = await apiFetch(`${baseUrl}/api/approvals`);
    expect(response.status).toBe(200);
    const listed = await response.json();
    expect(listed.count).toBe(0);

    const request = create();
    const retrieved = await apiFetch(`${baseUrl}/api/approvals/${request.id}`);
    expect(retrieved.status).toBe(200);
    expect((await retrieved.json()).status).toBe("PENDING");

    const after = await (await apiFetch(`${baseUrl}/api/approvals`)).json();
    expect(after.count).toBe(1);
    expect(after.requests[0].id).toBe(request.id);
    const history = await apiFetch(`${baseUrl}/api/approvals/audit/history`);
    expect(history.status).toBe(200);
    expect((await history.json()).logs.map((log: { eventType: string }) => log.eventType)).toContain("REQUEST_CREATED");
  });

  it("returns 404 for missing approval IDs and 400 for malformed execution IDs", async () => {
    const missing = "00000000-0000-4000-8000-000000000000";
    expect((await apiFetch(`${baseUrl}/api/approvals/${missing}`)).status).toBe(404);
    expect((await apiFetch(`${baseUrl}/api/executions/not-a-uuid`)).status).toBe(400);
    expect((await apiFetch(`${baseUrl}/api/executions/${missing}`)).status).toBe(404);
  });

  it("rejects unauthenticated, spoofed reviewer, and invalid decision requests", async () => {
    const request = create();
    const noReviewer = await fetch(`${baseUrl}/api/approvals/${request.id}/decision`, {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
      body: JSON.stringify({ decision: "APPROVED", reason: "Reviewed for test workflow" }),
    });
    expect(noReviewer.status).toBe(401);
    expect((await noReviewer.json()).error).toMatch(/authentication required/);

    process.env.SECUREOPS_REVIEWER_ID = "configured-reviewer";
    const spoofed = await decide(request.id, "APPROVED", { reviewerId: "client-admin" });
    expect(spoofed.status).toBe(400);
    const invalid = await apiFetch(`${baseUrl}/api/approvals/${request.id}/decision`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "MAYBE", reason: "short" }),
    });
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error).toBe("Invalid decision request");
  });

  it("rejects malformed JSON with a JSON 400 response", async () => {
    process.env.SECUREOPS_REVIEWER_ID = "configured-reviewer";
    const response = await apiFetch(`${baseUrl}/api/approvals/00000000-0000-4000-8000-000000000000/decision`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{bad-json",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Malformed JSON" });
  });

  it.each(["PENDING", "REJECTED"]) ("blocks execution of %s approval without creating an execution", async (status) => {
    const request = create();
    if (status === "REJECTED") await decide(request.id, "REJECTED");
    const response = await apiFetch(`${baseUrl}/api/executions/${request.id}`, { method: "POST" });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("Approval request is not approved");
    expect(testDb.select().from(executions).all()).toHaveLength(0);
    expect(testDb.select().from(auditLogs).all().map((log) => log.eventType)).toContain("EXECUTION_REJECTED_UNAPPROVED");
  });

  it.each([
    ["CREATE_DEPLOYMENT", { serviceName: "payment-api", version: "2.1.0", environment: "staging" }, "simulated_deployment_succeeded"],
    ["RESTART_SERVICE", { serviceName: "payment-api" }, "simulated_restart_succeeded"],
    ["ROLLBACK_DEPLOYMENT", { serviceName: "payment-api", targetVersion: "1.8.0" }, "simulated_rollback_succeeded"],
  ])("completes the approved %s workflow and preserves audit order", async (action, details, expectedResult) => {
    const request = create(action, details);
    expect((await decide(request.id)).status).toBe(200);
    const execute = await apiFetch(`${baseUrl}/api/executions/${request.id}`, { method: "POST" });
    expect([200, 202]).toContain(execute.status);
    const started = await execute.json();
    const completed = await waitForCompletion(request.id);
    expect(completed.status).toBe("SUCCEEDED");
    expect(JSON.parse(completed.result ?? "{}").result).toBe(expectedResult);

    const fetched = await apiFetch(`${baseUrl}/api/executions/${started.executionId}`);
    expect(fetched.status).toBe(200);
    expect((await fetched.json()).status).toBe("SUCCEEDED");
    const byRequest = await apiFetch(`${baseUrl}/api/requests/${request.id}/execution`);
    expect(byRequest.status).toBe(200);

    const events = testDb.select().from(auditLogs).all().filter((entry) => entry.approvalId === request.id).map((entry) => entry.eventType);
    expect(events).toEqual(["REQUEST_CREATED", "REQUEST_APPROVED", "EXECUTION_REQUESTED", "EXECUTION_STARTED", "EXECUTION_SUCCEEDED"]);
    const history = await (await apiFetch(`${baseUrl}/api/approvals/audit/history`)).json();
    const listedEvents = history.logs.filter((entry: { approvalId: string }) => entry.approvalId === request.id).map((entry: { eventType: string }) => entry.eventType);
    expect(listedEvents).toEqual([...events].reverse());
  });

  it("returns the existing record for duplicate and concurrent execution requests", async () => {
    const request = create();
    await decide(request.id);
    const responses = await Promise.all([
      apiFetch(`${baseUrl}/api/executions/${request.id}`, { method: "POST" }),
      apiFetch(`${baseUrl}/api/executions/${request.id}`, { method: "POST" }),
    ]);
    const bodies = await Promise.all(responses.map((response) => response.json()));
    expect(bodies[0].executionId).toBe(bodies[1].executionId);
    expect(testDb.select().from(executions).all()).toHaveLength(1);
    expect((await waitForCompletion(request.id)).status).toBe("SUCCEEDED");
    const fetched = await apiFetch(`${baseUrl}/api/executions`);
    expect((await fetched.json()).count).toBe(1);
  });

  it("does not create an orphan execution when a request lookup fails", async () => {
    const before = testDb.select().from(executions).all();
    const response = await apiFetch(`${baseUrl}/api/executions/00000000-0000-4000-8000-000000000000`, { method: "POST" });
    expect(response.status).toBe(404);
    expect(testDb.select().from(executions).all()).toEqual(before);
  });
});
