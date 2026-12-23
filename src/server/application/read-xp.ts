import { eq, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { lessonCompletion } from "@/server/db/schema";
import type { Learner } from "./learner";

export type LearnerXp = {
  /** All the XP earned from Lesson Completions. */
  totalXp: number;
  /** The XP still available to spend in the Store. */
  xpBalance: number;
};

/** The Learner's Total XP and XP Balance. */
export async function readXp(
  db: Database,
  learner: Learner,
  _now: Date,
): Promise<LearnerXp> {
  const [row] = await db
    .select({
      totalXp: sql<number>`coalesce(sum(${lessonCompletion.xp}), 0)::int`,
    })
    .from(lessonCompletion)
    .where(eq(lessonCompletion.learnerId, learner.id));
  const totalXp = row?.totalXp ?? 0;
  // Nothing can be spent until Purchases exist, so the whole Total XP is
  // still available.
  return { totalXp, xpBalance: totalXp };
}
