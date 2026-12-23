import { randomBytes } from "node:crypto";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/**
 * A maintenance database on the PostgreSQL server the tests run against. The
 * default matches `.env.development` and the CI service.
 */
const SERVER_URL =
  process.env.TEST_DATABASE_SERVER_URL ??
  "postgres://local_user:local_password@localhost:5432/postgres";

const migrationsFolder = path.resolve("drizzle");

export type TestDatabase = {
  url: string;
  drop: () => Promise<void>;
};

// Several worktrees share one PostgreSQL server and run tests at the same
// time, so every run gets its own database with a name nobody else can pick.
function uniqueDatabaseName(): string {
  const suffix = `${Date.now().toString(36)}_${process.pid}_${randomBytes(4).toString("hex")}`;
  return `xtudy_test_${suffix}`;
}

/**
 * Creates an empty, uniquely named database, migrates it from scratch and
 * returns its URL along with a function that drops it.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = uniqueDatabaseName();
  const server = postgres(SERVER_URL, { max: 1, onnotice: () => {} });

  try {
    await server.unsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await server.end();
  }

  const url = new URL(SERVER_URL);
  url.pathname = `/${name}`;

  const drop = async () => {
    const admin = postgres(SERVER_URL, { max: 1, onnotice: () => {} });
    try {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    } finally {
      await admin.end();
    }
  };

  const client = postgres(url.toString(), { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle({ client }), { migrationsFolder });
  } catch (error) {
    await client.end();
    await drop();
    throw error;
  }
  await client.end();

  return { url: url.toString(), drop };
}
