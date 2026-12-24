import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Locally, read DATABASE_URL the way `next dev` does. Variables already set
// in the environment, as in CI or production, take precedence.
for (const file of [".env.local", ".env.development"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: {
    // Only `drizzle-kit migrate` needs a database. `drizzle-kit generate` works offline.
    url: process.env.DATABASE_URL ?? "",
  },
});
