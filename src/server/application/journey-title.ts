/** Longest title a Learner can give to a Journey or a Phase. */
export const MAX_TITLE_LENGTH = 200;

/**
 * The title as it is stored: trimmed. Null when it cannot be one: empty,
 * too long, or holding a NUL character, which PostgreSQL text cannot store.
 */
export function normalizeTitle(value: string): string | null {
  const title = value.trim();
  if (title === "" || title.length > MAX_TITLE_LENGTH) return null;
  if (title.includes("\u0000")) return null;
  return title;
}
