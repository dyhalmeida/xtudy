import { eq, sql } from "drizzle-orm";
import { addDays } from "@/lib/calendar-day";
import { computeStreaks } from "@/lib/streak";
import type { Database } from "@/server/db/client";
import { lessonCompletion } from "@/server/db/schema";
import type { Learner } from "./learner";
import { studyDayOf } from "./study-day";

/**
 * One calendar day for the Consistency Panel. Only Study Days are listed: a day
 * that is not listed had no Lesson Completion.
 */
export type ConsistencyDay = {
  /** `YYYY-MM-DD` in São Paulo. */
  date: string;
  /**
   * The day's Study Time in whole minutes, rounded up so that a day never
   * falls under the intensity level its real time belongs to. 0 for a Study
   * Day with only texts, links or quizzes.
   */
  studyMinutes: number;
  isStudyDay: true;
  /** Rest Days come with the Store. */
  isRestDay: false;
};

export type Consistency = {
  /** Today in São Paulo, as `YYYY-MM-DD`. */
  today: string;
  /** The Study Days of the last 53 weeks, oldest first. */
  days: ConsistencyDay[];
  currentStreak: number;
  bestStreak: number;
};

/**
 * The year grid is 53 weeks that start on a Sunday and end in the current
 * week, so it begins at most 370 days before today.
 */
const YEAR_LOOKBACK_DAYS = 370;

/**
 * The Learner's Study Days with their Study Time, and their Streaks. One
 * grouped read of the Lesson Completions serves both: a Study Day is a day
 * with a completion, and its Study Time is the sum of those completions.
 */
export async function readConsistency(
  db: Database,
  learner: Learner,
  now: Date,
): Promise<Consistency> {
  const today = studyDayOf(now);
  const firstShownDay = addDays(today, -YEAR_LOOKBACK_DAYS);

  const rows = await db
    .select({
      date: lessonCompletion.studyDay,
      studyTimeSeconds: sql<number>`sum(${lessonCompletion.studyTimeSeconds})::int`,
    })
    .from(lessonCompletion)
    .where(eq(lessonCompletion.learnerId, learner.id))
    .groupBy(lessonCompletion.studyDay)
    .orderBy(lessonCompletion.studyDay);

  const streaks = computeStreaks({
    studyDays: rows.map((row) => row.date),
    today,
  });

  return {
    today,
    days: rows
      .filter((row) => row.date >= firstShownDay)
      .map((row) => ({
        date: row.date,
        studyMinutes: Math.ceil(row.studyTimeSeconds / 60),
        isStudyDay: true,
        isRestDay: false,
      })),
    currentStreak: streaks.current,
    bestStreak: streaks.best,
  };
}
