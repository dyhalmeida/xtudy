/** PostgreSQL's SQLSTATE for a unique constraint violation. */
export const UNIQUE_VIOLATION = "23505";

/** PostgreSQL's SQLSTATE for a foreign key violation. */
export const FOREIGN_KEY_VIOLATION = "23503";

/** Whether the error, or one it wraps, carries this PostgreSQL SQLSTATE. */
export function hasPostgresCode(error: unknown, code: string): boolean {
  let current: unknown = error;
  while (typeof current === "object" && current !== null) {
    if ("code" in current && current.code === code) return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}
