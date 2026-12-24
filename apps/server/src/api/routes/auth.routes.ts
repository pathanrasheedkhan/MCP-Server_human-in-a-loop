import { Router } from "express";
import { db } from "../../database/db.js";
import { authenticateReviewer, clearReviewerSession, createRequireReviewer, readReviewerSession, requireCsrf, reviewerAuthConfigured, revokeReviewerSession, setReviewerSession } from "../middleware/reviewer-auth.js";

type AppDatabase = typeof db;

export function createAuthRouter(database: AppDatabase = db) {
  const router = Router();
  const requireReviewer = createRequireReviewer(database);

  router.post("/login", (req, res) => {
    if (!reviewerAuthConfigured()) {
      res.status(503).json({ error: "Reviewer authentication is not configured" });
      return;
    }
    const reviewer = authenticateReviewer(req.body?.username, req.body?.password);
    if (!reviewer) {
      res.status(401).json({ error: "Invalid reviewer credentials" });
      return;
    }
    const csrfToken = setReviewerSession(res, reviewer, database);
    res.json({ reviewer: { id: reviewer.id }, csrfToken });
  });

  router.get("/session", async (req, res) => {
    const session = await readReviewerSession(req, database);
    if (!session) {
      res.status(401).json({ error: "Reviewer authentication required" });
      return;
    }
    res.json({ reviewer: session.reviewer, csrfToken: session.csrfToken });
  });

  router.post("/logout", requireReviewer, requireCsrf, async (req, res, next) => {
    try {
      if (req.reviewerSessionId) await revokeReviewerSession(req.reviewerSessionId, database);
      clearReviewerSession(res);
      res.status(204).end();
    } catch (error) { next(error); }
  });
  return router;
}

export default createAuthRouter();
