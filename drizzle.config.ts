import { defineConfig } from "drizzle-kit";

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
