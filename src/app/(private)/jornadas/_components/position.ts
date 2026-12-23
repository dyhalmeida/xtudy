/**
 * A position typed by a form: "end", or a whole number from 0. Anything else,
 * including a missing or empty field, is NaN, which the operations refuse.
 */
export function parsePosition(value: string): number {
  if (value === "end") return Number.MAX_SAFE_INTEGER;
  if (value.trim() === "") return Number.NaN;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : Number.NaN;
}
