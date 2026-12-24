
import * as z from "zod/v4";

export const createDeploymentSchema = z.object({
  serviceName: z.string().trim().min(1).max(100),
  version: z.string().trim().min(1).max(50),
  environment: z.enum([
    "development",
    "staging",
    "production",
  ]),
});

export const restartServiceSchema = z.object({
  serviceName: z.string().trim().min(1).max(100),
  reason: z.string().trim().min(10).max(500),
});

export const rollbackDeploymentSchema = z.object({
  serviceName: z.string().trim().min(1).max(100),
  targetVersion: z.string().trim().min(1).max(50),
  reason: z.string().trim().min(10).max(500),
});
