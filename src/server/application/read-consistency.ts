import { eq, sql } from "drizzle-orm";
import { addDays } from "@/lib/calendar-day";
import { computeStreaks } from "@/lib/streak";
import type { Database } from "@/server/db/client";
import { lessonCompletion } from "@/server/db/schema";
import type { Learner } from "./learner";
import {
  REST_DAY_STOCK_LIMIT,
  readOwnedRestDays,
  restDaysOf,
  summarizeRestDays,
} from "./rest-days";
import { studyDayOf } from "./study-day";

/**
 * One calendar day for the Consistency Panel. Only Study Days and Rest Days
 * are listed: a day that is not listed had no Lesson Completion. A day is
 * never both: studying on a Rest Day makes it a Study Day.
 */
export type ConsistencyDay =
  | {
      /** `YYYY-MM-DD` in São Paulo. */
      date: string;
      /**
       * The day's Study Time in whole minutes, rounded up so that a day never
       * falls under the intensity level its real time belongs to. 0 for a
       * Study Day with only texts, links or quizzes.
       */
      studyMinutes: number;
      isStudyDay: true;
      isRestDay: false;
    }
  | {
      /** `YYYY-MM-DD` in São Paulo, today, earlier or scheduled later. */
      date: string;
      studyMinutes: 0;
      isStudyDay: false;
      isRestDay: true;
    };

export type Consistency = {
  /** Today in São Paulo, as `YYYY-MM-DD`. */
  today: string;
  /**
   * The Study Days and Rest Days of the last 53 weeks, oldest first, followed
   * by the Rest Days scheduled after today.
   */
  days: ConsistencyDay[];
  currentStreak: number;
  bestStreak: number;
  /** Rest Days owned and not used, scheduled or not. */
  restDaysInStock: number;
  restDayStockLimit: number;
};

/**
 * The year grid is 53 weeks that start on a Sunday and end in the current
 * week, so it begins at most 370 days before today.
 */
const YEAR_LOOKBACK_DAYS = 370;

/**
 * The Learner's Study Days with their Study Time, their Rest Days, and their
 * Streaks. One grouped read of the Lesson Completions serves both: a Study Day
 * is a day with a completion, and its Study Time is the sum of those
 * completions. A Rest Day keeps the Streak without adding to it.
 */
export async function readConsistency(
  db: Database,
  learner: Learner,
  now: Date,
): Promise<Consistency> {
  const today = studyDayOf(now);
  const firstShownDay = addDays(today, -YEAR_LOOKBACK_DAYS);

  const [rows, ownedRestDays] = await Promise.all([
    db
      .select({
        date: lessonCompletion.studyDay,
        studyTimeSeconds: sql<number>`sum(${lessonCompletion.studyTimeSeconds})::int`,
      })
      .from(lessonCompletion)
      .where(eq(lessonCompletion.learnerId, learner.id))
      .groupBy(lessonCompletion.studyDay)
      .orderBy(lessonCompletion.studyDay),
    readOwnedRestDays(db, learner, today),
  ]);
  const restDays = restDaysOf(ownedRestDays);

  const streaks = computeStreaks({
    studyDays: rows.map((row) => row.date),
    restDays,
    today,
  });

  const days: ConsistencyDay[] = [
    ...rows.map((row) => ({
      date: row.date,
      studyMinutes: Math.ceil(row.studyTimeSeconds / 60),
      isStudyDay: true as const,
      isRestDay: false as const,
    })),
    ...restDays.map((date) => ({
      date,
      studyMinutes: 0 as const,
      isStudyDay: false as const,
      isRestDay: true as const,
    })),
  ];

  return {
    today,
    days: days
      .filter((day) => day.date >= firstShownDay)
      .sort((first, second) => first.date.localeCompare(second.date)),
    currentStreak: streaks.current,
    bestStreak: streaks.best,
    restDaysInStock: summarizeRestDays(ownedRestDays).inStock,
    restDayStockLimit: REST_DAY_STOCK_LIMIT,
  };
}
