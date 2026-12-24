
import { defineConfig } from "drizzle-kit";
import { dirname, isAbsolute, resolve } from "node:path";
import { mkdirSync } from "node:fs";

const configuredPath = process.env.SECUREOPS_DB_PATH?.trim() || "./secureops.db";
const databasePath = isAbsolute(configuredPath) ? configuredPath : resolve(configuredPath);
mkdirSync(dirname(databasePath), { recursive: true });

export default defineConfig({
  schema: "./apps/server/src/database/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: {
    url: databasePath,
  },
});
