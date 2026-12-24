import type { TestProject } from "vitest/node";
import { createTestDatabase } from "../helpers/database";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/**
 * Global setup: one fresh, migrated database per test run, dropped at the end.
 * Test files read its URL with `inject("databaseUrl")`.
 */
export default async function setup(project: TestProject) {
  const database = await createTestDatabase();
  project.provide("databaseUrl", database.url);

  return () => database.drop();
}
