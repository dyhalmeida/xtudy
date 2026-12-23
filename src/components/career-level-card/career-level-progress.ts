import type { ICareerLevel, TCareerLevelProgress } from "./career-level.types";

/** Finds the Career Level a Total XP reaches. `levels` must be sorted by `minXp`. */
export function careerLevelProgress(
  levels: ICareerLevel[],
  totalXp: number,
): TCareerLevelProgress {
  const index = levels.findLastIndex((level) => level.minXp <= totalXp);
  const current = levels[Math.max(index, 0)];
  const next = levels[index + 1] ?? null;
  if (!next) return { current, next, xpToNext: 0, ratio: 1 };

  return {
    current,
    next,
    xpToNext: next.minXp - totalXp,
    ratio: (totalXp - current.minXp) / (next.minXp - current.minXp),
  };
}
