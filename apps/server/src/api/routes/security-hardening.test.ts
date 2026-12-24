import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createApp } from "./app.js";
import { createApprovalRequest } from "../../services/approval.service.js";
import { testDb } from "../../database/test-db.js";
import { approvals, auditLogs, executions, reviewerSessions } from "../../database/schema.js";
import { validateApiConfiguration, dashboardOrigin } from "../../config.js";

const trustedOrigin = "https://dashboard.secureops.test";

describe("Hosted API security hardening", () => {
  let server: Server;
  let baseUrl: string;
  let priorEnv: NodeJS.ProcessEnv;

  beforeAll(async () => {
    priorEnv = { ...process.env };
    process.env.NODE_ENV = "production";
    process.env.SECUREOPS_CORS_ORIGIN = trustedOrigin;
    process.env.SECUREOPS_AUTH_SECRET = "production-test-secret-with-at-least-32-characters";
    process.env.SECUREOPS_REVIEWER_ID = "hosted-reviewer";
    process.env.SECUREOPS_REVIEWER_PASSWORD = "strong-test-password-123";
    server = createApp(testDb).listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test API failed to listen");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    for (const key of Object.keys(process.env)) if (!(key in priorEnv)) delete process.env[key];
    Object.assign(process.env, priorEnv);
  });

  beforeEach(() => {
    testDb.delete(auditLogs).run();
    testDb.delete(executions).run();
    testDb.delete(approvals).run();
    testDb.delete(reviewerSessions).run();
  });

  async function login() {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { Origin: trustedOrigin, "Content-Type": "application/json" },
      body: JSON.stringify({ username: "hosted-reviewer", password: "strong-test-password-123" }),
    });
    const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
    const body = await response.json();
    return { response, cookie, csrfToken: body.csrfToken as string };
  }

  function mutation(path: string, cookie: string, csrfToken?: string, origin = trustedOrigin, method = "POST") {
    const headers = new Headers({ Origin: origin, Cookie: cookie });
    if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
    return fetch(`${baseUrl}${path}`, { method, headers });
  }

  it("requires exact Origin for login and rejects missing and untrusted origins", async () => {
    for (const origin of [undefined, "https://attacker.example"]) {
      const headers = new Headers({ "Content-Type": "application/json" });
      if (origin) headers.set("Origin", origin);
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST", headers,
        body: JSON.stringify({ username: "hosted-reviewer", password: "strong-test-password-123" }),
      });
      expect(response.status).toBe(403);
    }
    const trustedLogin = await login();
    expect(trustedLogin.response.status).toBe(200);
    expect(trustedLogin.response.headers.get("access-control-allow-origin")).toBe(trustedOrigin);
    const badPreflight = await fetch(`${baseUrl}/api/executions`, { method: "OPTIONS", headers: { Origin: "https://attacker.example", "Access-Control-Request-Method": "POST" } });
    expect(badPreflight.status).toBe(403);
  });

  it("requires the session-bound CSRF token for approval decisions and logout", async () => {
    const session = await login();
    const request = createApprovalRequest("CREATE_DEPLOYMENT", { serviceName: "demo", version: "1.0", environment: "staging" }, testDb);
    const path = `/api/approvals/${request.id}/decision`;
    expect((await mutation(path, session.cookie)).status).toBe(403);
    expect((await mutation(path, session.cookie, "invalid-token")).status).toBe(403);
    expect((await mutation("/api/auth/logout", session.cookie)).status).toBe(403);
    const approved = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { Origin: trustedOrigin, Cookie: session.cookie, "Content-Type": "application/json", "X-CSRF-Token": session.csrfToken },
      body: JSON.stringify({ decision: "APPROVED", reason: "Reviewed by test" }),
    });
    expect(approved.status).toBe(200);
  });

  it("rejects unauthenticated execution despite a trusted Origin", async () => {
    const response = await mutation("/api/executions/00000000-0000-4000-8000-000000000000", "", "", trustedOrigin);
    expect(response.status).toBe(401);
  });

  it("returns a production Secure, HttpOnly, SameSite=Strict cookie and exposes the CSRF token only through authenticated session responses", async () => {
    const session = await login();
    expect(session.response.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(session.response.headers.get("set-cookie")).toMatch(/Secure/i);
    expect(session.response.headers.get("set-cookie")).toMatch(/SameSite=Strict/i);
    expect(session.csrfToken).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    const initialized = await fetch(`${baseUrl}/api/auth/session`, { headers: { Cookie: session.cookie } });
    expect(initialized.status).toBe(200);
    expect((await initialized.json()).csrfToken).toBe(session.csrfToken);
  });

  it("revokes a session server-side so a copied cookie cannot be reused after logout", async () => {
    const session = await login();
    expect((await mutation("/api/auth/logout", session.cookie, session.csrfToken)).status).toBe(204);
    expect((await fetch(`${baseUrl}/api/auth/session`, { headers: { Cookie: session.cookie } })).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/executions`, { headers: { Cookie: session.cookie } })).status).toBe(401);
  });

  it("rejects expired persistent sessions", async () => {
    const session = await login();
    const encoded = decodeURIComponent(session.cookie.split("=").slice(1).join("="));
    const payload = JSON.parse(Buffer.from(encoded.split(".")[0], "base64url").toString()) as { sid: string };
    testDb.update(reviewerSessions).set({ expiresAt: Date.now() - 1 }).where(eq(reviewerSessions.id, payload.sid)).run();
    expect((await fetch(`${baseUrl}/api/auth/session`, { headers: { Cookie: session.cookie } })).status).toBe(401);
  });

  it("fails production startup validation for missing or weak credentials and rejects wildcard CORS", () => {
    expect(() => validateApiConfiguration({ NODE_ENV: "production" })).toThrow(/AUTH_SECRET/);
    expect(() => validateApiConfiguration({ NODE_ENV: "production", SECUREOPS_AUTH_SECRET: "x".repeat(32), SECUREOPS_REVIEWER_ID: "reviewer", SECUREOPS_REVIEWER_PASSWORD: "short", SECUREOPS_CORS_ORIGIN: trustedOrigin })).toThrow(/16 characters/);
    expect(() => dashboardOrigin({ NODE_ENV: "production", SECUREOPS_CORS_ORIGIN: "*" })).toThrow(/wildcard/);
    expect(() => validateApiConfiguration({ NODE_ENV: "development" })).not.toThrow();
    expect(dashboardOrigin({ NODE_ENV: "development" })).toBe("http://localhost:5173");
    expect(() => validateApiConfiguration({ NODE_ENV: "development", HOST: "0.0.0.0" })).toThrow(/NODE_ENV=production/);
  });
});
