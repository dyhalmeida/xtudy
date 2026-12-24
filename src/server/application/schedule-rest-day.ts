import { and, eq } from "drizzle-orm";
import { addDays, isCalendarDay } from "@/lib/calendar-day";
import type { Database } from "@/server/db/client";
import { lessonCompletion, purchase } from "@/server/db/schema";
import type { Learner } from "./learner";
import { lockLearnerForPurchases } from "./purchase-ledger";
import {
  REST_DAY_SPACING_DAYS,
  readOwnedRestDays,
  restDaysOf,
} from "./rest-days";
import { studyDayOf } from "./study-day";

export type RestDayScheduleResult =
  | { status: "scheduled"; day: string }
  /** Not a calendar day written as `YYYY-MM-DD`. */
  | { status: "invalid_day" }
  /** Only today or a later day in São Paulo. */
  | { status: "day_in_past"; today: string }
  /** Every Rest Day in stock is scheduled already, or there is none. */
  | { status: "no_rest_day_ready" }
  /** The day has a Lesson Completion, so it needs no Rest Day. */
  | { status: "day_already_studied" }
  /** Another Rest Day, scheduled or used, falls within 7 days of it. */
  | { status: "too_close"; conflictingDay: string; spacingDays: number };

/**
 * Schedules one of the Learner's Rest Days in stock, the oldest one, for today
 * or a later day in São Paulo. At most 1 Rest Day is used in any 7 days, so
 * two Rest Days are always at least 7 days apart. Scheduling takes the same
 * lock as Purchases, so simultaneous ones never break that rule.
 */
export async function scheduleRestDay(
  db: Database,
  learner: Learner,
  now: Date,
  input: { day: string },
): Promise<RestDayScheduleResult> {
  const { day } = input;
  if (!isCalendarDay(day)) return { status: "invalid_day" };
  const today = studyDayOf(now);
  if (day < today) return { status: "day_in_past", today };

  return db.transaction(async (tx) => {
    await lockLearnerForPurchases(tx, learner);

    const owned = await readOwnedRestDays(tx, learner, today);
    const ready = owned.find(
      (item) => !item.isUsed && item.scheduledDay === null,
    );
    if (!ready) return { status: "no_rest_day_ready" };

    const [studied] = await tx
      .select({ id: lessonCompletion.id })
      .from(lessonCompletion)
      .where(
        and(
          eq(lessonCompletion.learnerId, learner.id),
          eq(lessonCompletion.studyDay, day),
        ),
      )
      .limit(1);
    if (studied) return { status: "day_already_studied" };

    const firstAllowedAfter = addDays(day, -REST_DAY_SPACING_DAYS);
    const lastAllowedBefore = addDays(day, REST_DAY_SPACING_DAYS);
    const conflictingDay = restDaysOf(owned).find(
      (other) => other > firstAllowedAfter && other < lastAllowedBefore,
    );
    if (conflictingDay) {
      return {
        status: "too_close",
        conflictingDay,
        spacingDays: REST_DAY_SPACING_DAYS,
      };
    }

    await tx
      .update(purchase)
      .set({ scheduledDay: day })
      .where(eq(purchase.id, ready.purchaseId));
    return { status: "scheduled", day };
  });
}
