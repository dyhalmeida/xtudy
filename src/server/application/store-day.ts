import { and, eq, sql } from "drizzle-orm";
import { weekdayOf } from "@/lib/calendar-day";
import type { Database } from "@/server/db/client";
import { lessonCompletion } from "@/server/db/schema";
import type { Learner } from "./learner";
import type { StudyToday } from "./reward-locks";
import { studyDayOf } from "./study-day";
import type { Transaction } from "./xp-ledger";

/**
 * Today in São Paulo for the Store: the day, its weekday and the Study Time
 * the Learner has logged for it so far.
 */
export async function readStudyToday(
  db: Database | Transaction,
  learner: Learner,
  now: Date,
): Promise<StudyToday & { day: string }> {
  const day = studyDayOf(now);
  const [row] = await db
    .select({
      seconds: sql<number>`coalesce(sum(${lessonCompletion.studyTimeSeconds}), 0)::int`,
    })
    .from(lessonCompletion)
    .where(
      and(
        eq(lessonCompletion.learnerId, learner.id),
        eq(lessonCompletion.studyDay, day),
      ),
    );
  return {
    day,
    weekday: weekdayOf(day),
    studyTimeSeconds: row?.seconds ?? 0,
  };
}
