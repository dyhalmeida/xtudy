import type { ICareerLevel } from "@/components/career-level-card/career-level.types";
import { careerLevelProgress } from "@/components/career-level-card/career-level-progress";

/** The Career Levels of the spec and the Total XP that reaches each one. */
export const CAREER_LEVELS: ICareerLevel[] = [
  { name: "Estagiário", track: "Início", minXp: 0 },
  { name: "Júnior I", track: "Júnior", minXp: 1200 },
  { name: "Júnior II", track: "Júnior", minXp: 2700 },
  { name: "Júnior III", track: "Júnior", minXp: 5700 },
  { name: "Pleno I", track: "Pleno", minXp: 7500 },
  { name: "Pleno II", track: "Pleno", minXp: 10800 },
  { name: "Sênior I", track: "Sênior", minXp: 15300 },
  { name: "Sênior II", track: "Sênior", minXp: 18600 },
  { name: "Sênior III", track: "Sênior", minXp: 21600 },
  { name: "Especialista", track: "Liderança técnica", minXp: 23700 },
  { name: "Staff", track: "Liderança técnica", minXp: 25800 },
  { name: "Principal", track: "Liderança técnica", minXp: 27600 },
];

/** The Career Level a Total XP reaches: a level starts exactly at its `minXp`. */
export function careerLevelAt(totalXp: number): ICareerLevel {
  return careerLevelProgress(CAREER_LEVELS, totalXp).current;
}

/**
 * The Career Level a gain of XP reaches for the first time, or `null` when
 * the Learner stays at the same level.
 */
export function careerLevelReached(
  xpBefore: number,
  xpAfter: number,
): ICareerLevel | null {
  const before = careerLevelAt(xpBefore);
  const after = careerLevelAt(xpAfter);
  return after.minXp > before.minXp ? after : null;
}
