import type { Database } from "@/server/db/client";
import type { Learner } from "./learner";
import { type LearnerXp, sumXp } from "./xp-ledger";

export type { LearnerXp } from "./xp-ledger";

/** The Learner's Total XP and XP Balance. */
export async function readXp(
  db: Database,
  learner: Learner,
  _now: Date,
): Promise<LearnerXp> {
  return sumXp(db, learner);
}
