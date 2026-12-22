
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./apps/server/src/database/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: {
    url: "./secureops.db",
  },
});
