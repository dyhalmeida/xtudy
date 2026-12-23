import { and, eq, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { lessonCompletion, purchase } from "@/server/db/schema";
import type { Learner } from "./learner";

/** A transaction opened with `db.transaction`. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type LearnerXp = {
  /** All the XP earned from Lesson Completions. */
  totalXp: number;
  /** The XP still available to spend in the Store. */
  xpBalance: number;
};

/**
 * Total XP comes from Lesson Completions only, so spending never lowers it or
 * the Career Level. The XP Balance is Total XP minus the price paid for every
 * Purchase that was not cancelled.
 */
export async function sumXp(
  db: Database | Transaction,
  learner: Learner,
): Promise<LearnerXp> {
  const earned = db
    .select({
      xp: sql<number>`coalesce(sum(${lessonCompletion.xp}), 0)::int`,
    })
    .from(lessonCompletion)
    .where(eq(lessonCompletion.learnerId, learner.id));
  const spent = db
    .select({
      xp: sql<number>`coalesce(sum(${purchase.pricePaidXp}), 0)::int`,
    })
    .from(purchase)
    .where(
      and(eq(purchase.learnerId, learner.id), isNull(purchase.cancelledAt)),
    );
  const [[totalXp], [spentXp]] = await Promise.all([earned, spent]);

  const total = totalXp?.xp ?? 0;
  return { totalXp: total, xpBalance: total - (spentXp?.xp ?? 0) };
}
