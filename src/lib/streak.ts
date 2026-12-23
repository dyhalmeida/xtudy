import { addDays } from "./calendar-day";

export type StreakInput = {
  /** Days with at least one Lesson Completion, as `YYYY-MM-DD`. */
  studyDays: Iterable<string>;
  /**
   * Days bought as Rest Days. One neither breaks a Streak nor adds to it.
   * Optional until the Store sells them.
   */
  restDays?: Iterable<string>;
  /** `YYYY-MM-DD` in the Learner's time zone. */
  today: string;
};

export type Streaks = {
  /** The run that ends today, or yesterday while today has not ended. */
  current: number;
  /** The longest run, current or past. */
  best: number;
};

/**
 * The Streak is the number of Study Days in a row. A day with neither a Study
 * Day nor a Rest Day breaks it, except today: it only counts once it has a
 * Study Day, and until then the run that reached yesterday is still current.
 * Days after today are ignored.
 */
export function computeStreaks({
  studyDays,
  restDays = [],
  today,
}: StreakInput): Streaks {
  const studied = new Set<string>();
  for (const day of studyDays) if (day <= today) studied.add(day);
  if (studied.size === 0) return { current: 0, best: 0 };

  const rested = new Set(restDays);
  const first = [...studied].reduce((a, b) => (a < b ? a : b));

  let run = 0;
  let best = 0;
  for (let day = first; day < today; day = addDays(day, 1)) {
    if (studied.has(day)) run += 1;
    else if (!rested.has(day)) run = 0;
    best = Math.max(best, run);
  }

  // Today never breaks the run: it only adds to it once it has a Study Day.
  if (studied.has(today)) {
    run += 1;
    best = Math.max(best, run);
  }
  return { current: run, best };
}
