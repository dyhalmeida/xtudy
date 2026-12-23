import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = ReturnType<typeof drizzle<typeof schema>>;

export type DatabaseConnection = {
  db: Database;
  close: () => Promise<void>;
};

/**
 * Opens a connection pool. postgres.js connects lazily, so nothing reaches the
 * server until the first query.
 */
export function connectDatabase(url: string): DatabaseConnection {
  const client = postgres(url, { max: 5 });
  const db = drizzle({ client, schema, casing: "snake_case" });

  return { db, close: () => client.end() };
}
