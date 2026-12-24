export function dashboardOrigin(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.SECUREOPS_CORS_ORIGIN?.trim();
  if (!configured) {
    if (env.NODE_ENV === "production") throw new Error("SECUREOPS_CORS_ORIGIN is required in production");
    return "http://localhost:5173";
  }
  if (configured === "*" || configured.includes("*")) {
    throw new Error("SECUREOPS_CORS_ORIGIN must be one exact origin; wildcard origins are not allowed with credentials");
  }
  let parsed: URL;
  try { parsed = new URL(configured); }
  catch { throw new Error("SECUREOPS_CORS_ORIGIN must be a valid absolute origin"); }
  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.origin !== configured) {
    throw new Error("SECUREOPS_CORS_ORIGIN must contain only the exact origin (scheme, host, and optional port)");
  }
  return configured;
}

export function validateApiConfiguration(env: NodeJS.ProcessEnv = process.env): void {
  const host = env.HOST?.toLowerCase();
  const hostedBinding = Boolean(host && !["127.0.0.1", "localhost", "::1"].includes(host));
  if (hostedBinding && env.NODE_ENV !== "production") {
    throw new Error("NODE_ENV=production is required when binding the API to a non-local host");
  }
  if (env.NODE_ENV !== "production") return;
  if (!env.SECUREOPS_AUTH_SECRET || env.SECUREOPS_AUTH_SECRET.length < 32) {
    throw new Error("SECUREOPS_AUTH_SECRET must contain at least 32 characters in production");
  }
  if (!env.SECUREOPS_REVIEWER_ID?.trim()) throw new Error("SECUREOPS_REVIEWER_ID is required in production");
  if (!env.SECUREOPS_REVIEWER_PASSWORD || env.SECUREOPS_REVIEWER_PASSWORD.length < 16) {
    throw new Error("SECUREOPS_REVIEWER_PASSWORD must contain at least 16 characters in production");
  }
  dashboardOrigin(env);
}

export function isMutationMethod(method: string): boolean {
  return ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase());
}
