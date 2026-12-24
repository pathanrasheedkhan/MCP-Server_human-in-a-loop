
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

import * as schema from "./schema.js";
import { dirname, isAbsolute, resolve } from "node:path";
import { mkdirSync } from "node:fs";

// const sqlite = new Database("secureops.db");
const configuredPath = process.env.SECUREOPS_DB_PATH?.trim();
const databasePath = configuredPath
  ? (isAbsolute(configuredPath) ? configuredPath : resolve(configuredPath))
  : (process.env.NODE_ENV === "test" ? ":memory:" : "secureops.db");

if (databasePath !== ":memory:") mkdirSync(dirname(databasePath), { recursive: true });

const sqlite = new Database(databasePath);


sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle({
  client: sqlite,
  schema,
});

export { sqlite };
