import type { Request, Response, NextFunction } from "express";

export interface AuthenticatedReviewer {
  id: string;
}

declare global {
  namespace Express {
    interface Request {
      reviewer?: AuthenticatedReviewer;
    }
  }
}

export function requireReviewer(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const reviewerId = process.env.SECUREOPS_REVIEWER_ID;

  if (!reviewerId || reviewerId.trim().length === 0) {
    res.status(503).json({
      error: "Reviewer identity is not configured",
    });
    return;
  }

  req.reviewer = {
    id: reviewerId.trim(),
  };

  next();
}