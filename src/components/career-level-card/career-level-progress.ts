import type { ICareerLevel, TCareerLevelProgress } from "./career-level.types";

/**
 * Finds the Career Level a Total XP reaches. `levels` must be non-empty and
 * sorted by `minXp`; the first level starts at 0 XP, so it is always reached.
 */
export function careerLevelProgress(
  levels: ICareerLevel[],
  totalXp: number,
): TCareerLevelProgress {
  const index = Math.max(
    levels.findLastIndex((level) => level.minXp <= totalXp),
    0,
  );
  const current = levels[index];
  const next = levels[index + 1] ?? null;
  if (!next) return { current, next, xpToNext: 0, ratio: 1 };

  const span = next.minXp - current.minXp;
  return {
    current,
    next,
    xpToNext: next.minXp - totalXp,
    ratio: span > 0 ? Math.max(totalXp - current.minXp, 0) / span : 0,
  };
}
