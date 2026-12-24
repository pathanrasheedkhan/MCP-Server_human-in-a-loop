import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq, isNull, lt } from "drizzle-orm";
import type { Request, Response, NextFunction } from "express";
import { db } from "../../database/db.js";
import { reviewerSessions } from "../../database/schema.js";

const COOKIE_NAME = "secureops_reviewer";
const SESSION_SECONDS = 8 * 60 * 60;
type AppDatabase = typeof db;

export interface AuthenticatedReviewer { id: string }
declare global {
  namespace Express {
    interface Request {
      reviewer?: AuthenticatedReviewer;
      reviewerSessionId?: string;
      reviewerCsrfToken?: string;
    }
  }
}

function sessionSecret(): string | undefined {
  const secret = process.env.SECUREOPS_AUTH_SECRET;
  return secret && secret.length >= 32 ? secret : undefined;
}

function sign(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

function safeEqual(left: string, right: string): boolean {
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

export function authenticateReviewer(username: unknown, password: unknown): AuthenticatedReviewer | null {
  const configuredId = process.env.SECUREOPS_REVIEWER_ID?.trim();
  const configuredPassword = process.env.SECUREOPS_REVIEWER_PASSWORD;
  if (!sessionSecret() || !configuredId || !configuredPassword || typeof username !== "string" || typeof password !== "string") return null;
  if (!safeEqual(username, configuredId) || !safeEqual(password, configuredPassword)) return null;
  return { id: configuredId };
}

export function reviewerAuthConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.SECUREOPS_AUTH_SECRET && env.SECUREOPS_AUTH_SECRET.length >= 32 && env.SECUREOPS_REVIEWER_ID?.trim() && env.SECUREOPS_REVIEWER_PASSWORD && env.SECUREOPS_REVIEWER_PASSWORD.length >= 16);
}

export function setReviewerSession(res: Response, reviewer: AuthenticatedReviewer, database: AppDatabase = db): string {
  const secret = sessionSecret();
  if (!secret) throw new Error("Authentication is not configured");
  const expiresAt = Date.now() + SESSION_SECONDS * 1000;
  const sessionId = randomUUID();
  const csrfToken = randomBytes(32).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ id: reviewer.id, sid: sessionId, csrf: csrfToken, exp: expiresAt })).toString("base64url");
  const value = `${payload}.${sign(payload, secret)}`;
  database.delete(reviewerSessions).where(lt(reviewerSessions.expiresAt, Date.now())).run();
  database.insert(reviewerSessions).values({ id: sessionId, reviewerId: reviewer.id, expiresAt, revokedAt: null }).run();
  res.cookie(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS * 1000,
  });
  return csrfToken;
}

export function clearReviewerSession(res: Response): void {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

interface SessionPayload { id?: unknown; sid?: unknown; csrf?: unknown; exp?: unknown }

function decodeSession(req: Request): SessionPayload | null {
  const secret = sessionSecret();
  const cookieHeader = req.headers.cookie ?? "";
  const cookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
  let value: string | undefined;
  try { value = cookie ? decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1)) : undefined; }
  catch { return null; }
  if (!secret || !value) return null;
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra || !safeEqual(signature, sign(payload, secret))) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as SessionPayload;
    if (typeof session.id !== "string" || typeof session.sid !== "string" || typeof session.csrf !== "string" || typeof session.exp !== "number" || session.exp <= Date.now()) return null;
    return session;
  } catch { return null; }
}

export async function readReviewerSession(req: Request, database: AppDatabase = db): Promise<{ reviewer: AuthenticatedReviewer; sessionId: string; csrfToken: string } | null> {
  const session = decodeSession(req);
  if (!session || typeof session.id !== "string" || typeof session.sid !== "string" || typeof session.csrf !== "string" || typeof session.exp !== "number") return null;
  const stored = database.select().from(reviewerSessions).where(and(
    eq(reviewerSessions.id, session.sid),
    eq(reviewerSessions.reviewerId, session.id),
    isNull(reviewerSessions.revokedAt),
  )).get();
  if (!stored || stored.expiresAt <= Date.now() || stored.expiresAt !== session.exp) return null;
  return { reviewer: { id: session.id }, sessionId: session.sid, csrfToken: session.csrf };
}

export async function revokeReviewerSession(sessionId: string, database: AppDatabase = db): Promise<void> {
  database.update(reviewerSessions).set({ revokedAt: Date.now() }).where(and(
    eq(reviewerSessions.id, sessionId), isNull(reviewerSessions.revokedAt),
  )).run();
}

export function createRequireReviewer(database: AppDatabase = db) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await readReviewerSession(req, database);
      if (!session) {
        res.status(401).json({ error: "Reviewer authentication required" });
        return;
      }
      if (session.reviewer.id !== process.env.SECUREOPS_REVIEWER_ID?.trim()) {
        res.status(403).json({ error: "Reviewer authorization required" });
        return;
      }
      req.reviewer = session.reviewer;
      req.reviewerSessionId = session.sessionId;
      req.reviewerCsrfToken = session.csrfToken;
      next();
    } catch (error) { next(error); }
  };
}

export function requireCsrf(req: Request, res: Response, next: NextFunction) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase())) { next(); return; }
  const token = req.get("X-CSRF-Token");
  if (!token || !req.reviewerCsrfToken || !safeEqual(token, req.reviewerCsrfToken)) {
    res.status(403).json({ error: "Valid CSRF token required" });
    return;
  }
  next();
}
