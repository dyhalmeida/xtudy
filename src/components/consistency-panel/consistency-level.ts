import type {
  IConsistencyDay,
  TConsistencyLevel,
} from "./consistency-panel.types";

/**
 * The four Study Time levels of the spec: up to 30 minutes, up to 60, up to 120,
 * and over 120. A Study Day with 0 minutes still reaches level 1.
 */
export function consistencyLevel(day: IConsistencyDay): TConsistencyLevel {
  if (!day.isStudyDay) return 0;
  if (day.studyMinutes <= 30) return 1;
  if (day.studyMinutes <= 60) return 2;
  if (day.studyMinutes <= 120) return 3;
  return 4;
}
