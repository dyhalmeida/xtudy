import {
  type Application,
  createApplication,
} from "@/server/application/application";
import { type Auth, createAuth } from "@/server/auth/auth";
import { readServerConfig, type ServerConfig } from "@/server/config";
import { connectDatabase } from "@/server/db/client";

export type Services = {
  auth: Auth;
  application: Application;
  accessList: ServerConfig["auth"]["accessList"];
};

// Kept on globalThis so development reloads reuse one connection pool.
const store = globalThis as typeof globalThis & {
  xtudyServices?: Services | null;
};

/**
 * Sign-in and the application layer, or `null` when the configuration is
 * incomplete. Callers must treat `null` as "nobody is signed in".
 *
 * Reads environment variables, so call it only while handling a request
 * (after `headers()`, `cookies()` or `connection()`), never during prerender.
 */
export function getServices(): Services | null {
  if (store.xtudyServices !== undefined) return store.xtudyServices;

  const result = readServerConfig();
  if (!result.ok) {
    console.warn(
      `Sign-in is disabled until the configuration is fixed: ${result.problems.join("; ")}.`,
    );
    // In development, a fixed .env.local takes effect on the next request.
    if (process.env.NODE_ENV === "production") store.xtudyServices = null;
    return null;
  }

  const { db } = connectDatabase(result.config.databaseUrl);
  store.xtudyServices = {
    auth: createAuth(result.config.auth, db),
    application: createApplication(db),
    accessList: result.config.auth.accessList,
  };
  return store.xtudyServices;
}
