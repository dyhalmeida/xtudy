import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { addDays } from "@/lib/calendar-day";
import type { Database } from "@/server/db/client";
import { lessonCompletion, purchase } from "@/server/db/schema";
import type { Learner } from "./learner";
import type { Transaction } from "./xp-ledger";

export const REST_DAY_PRICE_XP = 240;
/** Rest Days the Learner owns and has not used. */
export const REST_DAY_STOCK_LIMIT = 2;
/** At most 1 Rest Day is used in any run of this many days. */
export const REST_DAY_SPACING_DAYS = 7;
/** The name a Rest Day Purchase keeps in the history. */
export const REST_DAY_ITEM_NAME = "Dia de descanso";

/** A Rest Day the Learner bought and did not cancel, read on a given day. */
export type OwnedRestDay = {
  purchaseId: string;
  purchaseDay: string;
  /**
   * The day it protects, or null while it waits in stock. A Rest Day whose
   * day became a Study Day is back in stock, so this is null for it too.
   */
  scheduledDay: string | null;
  /**
   * Its day went by with no Lesson Completion and can no longer get one: the
   * day after it ended too. A used Rest Day leaves the stock for good. See
   * docs/adr/0006.
   */
  isUsed: boolean;
};

/** The Rest Days part of the Store. */
export type RestDays = {
  priceXp: number;
  stockLimit: number;
  /** Owned and not used, scheduled or not. */
  inStock: number;
  /** In stock and not scheduled. */
  readyToSchedule: number;
  /** The days of the Rest Days in stock that are scheduled, oldest first. */
  scheduledDays: string[];
};

/**
 * The Learner's Rest Days that were not cancelled, oldest Purchase first. A
 * Rest Day is derived from its Purchase and the Learner's Study Days, so a
 * Lesson Completion logged later for its day, even for yesterday, returns it
 * to stock without touching the Purchase.
 */
export async function readOwnedRestDays(
  db: Database | Transaction,
  learner: Learner,
  today: string,
): Promise<OwnedRestDay[]> {
  const rows = await db
    .select({
      purchaseId: purchase.id,
      purchaseDay: purchase.purchaseDay,
      scheduledDay: purchase.scheduledDay,
      isStudyDay: sql<boolean>`exists (
        select 1 from ${lessonCompletion}
        where ${lessonCompletion.learnerId} = ${purchase.learnerId}
          and ${lessonCompletion.studyDay} = ${purchase.scheduledDay}
      )`,
    })
    .from(purchase)
    .where(
      and(
        eq(purchase.learnerId, learner.id),
        eq(purchase.kind, "rest_day"),
        isNull(purchase.cancelledAt),
      ),
    )
    .orderBy(asc(purchase.purchasedAt), asc(purchase.id));

  // Yesterday can still get a Lesson Completion, so only the days before it
  // are settled.
  const lastOpenDay = addDays(today, -1);
  return rows.map((row) => {
    const scheduledDay = row.isStudyDay ? null : row.scheduledDay;
    return {
      purchaseId: row.purchaseId,
      purchaseDay: row.purchaseDay,
      scheduledDay,
      isUsed: scheduledDay !== null && scheduledDay < lastOpenDay,
    };
  });
}

/** The days the Learner rests on: scheduled or used, never studied. */
export function restDaysOf(owned: OwnedRestDay[]): string[] {
  return owned
    .flatMap((item) => (item.scheduledDay === null ? [] : [item.scheduledDay]))
    .sort();
}

/** What the Store shows about Rest Days. */
export function summarizeRestDays(owned: OwnedRestDay[]): RestDays {
  const inStock = owned.filter((item) => !item.isUsed);
  return {
    priceXp: REST_DAY_PRICE_XP,
    stockLimit: REST_DAY_STOCK_LIMIT,
    inStock: inStock.length,
    readyToSchedule: inStock.filter((item) => item.scheduledDay === null)
      .length,
    scheduledDays: restDaysOf(inStock),
  };
}
