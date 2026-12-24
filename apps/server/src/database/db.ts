
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

import * as schema from "./schema.js";

// const sqlite = new Database("secureops.db");
const databasePath =
  process.env.SECUREOPS_DB_PATH ??
  (process.env.NODE_ENV === "test" ? ":memory:" : "secureops.db");

const sqlite = new Database(databasePath);


sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle({
  client: sqlite,
  schema,
});

export { sqlite };
