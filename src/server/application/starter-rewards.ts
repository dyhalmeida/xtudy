import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { learner as learnerTable, reward } from "@/server/db/schema";
import type { Learner } from "./learner";

type StarterReward = Omit<
  typeof reward.$inferInsert,
  "id" | "learnerId" | "createdAt" | "updatedAt"
>;

const SATURDAY_AND_SUNDAY = [0, 6];

/** The Rewards every Learner starts with, ready to edit later. */
export const STARTER_REWARDS: StarterReward[] = [
  {
    name: "Um episódio de anime",
    icon: "tv",
    priceXp: 60,
    minStudyMinutesToday: 30,
  },
  {
    name: "Uma hora de videogame",
    icon: "gamepad",
    priceXp: 120,
    minStudyMinutesToday: 30,
  },
  {
    name: "Dormir até mais tarde",
    icon: "bed",
    priceXp: 240,
    allowedWeekdays: SATURDAY_AND_SUNDAY,
  },
  { name: "Pedir delivery", icon: "bag", priceXp: 480 },
  { name: "Filme no cinema", icon: "clapperboard", priceXp: 600 },
  { name: "Upgrade do PC", icon: "monitor", priceXp: 12_000 },
];

/**
 * Gives the Learner the starter Rewards, once in their life. The mark on the
 * Learner is set in the same transaction that creates them, so a starter
 * Reward the Learner deletes never comes back. Simultaneous first visits wait
 * on the Learner's row: only the first one finds the mark unset.
 */
export async function seedStarterRewards(
  db: Database,
  learner: Learner,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    const marked = await tx
      .update(learnerTable)
      .set({ starterRewardsSeededAt: now })
      .where(
        and(
          eq(learnerTable.id, learner.id),
          isNull(learnerTable.starterRewardsSeededAt),
        ),
      )
      .returning({ id: learnerTable.id });
    if (marked.length === 0) return;

    await tx
      .insert(reward)
      .values(
        STARTER_REWARDS.map((item) => ({ ...item, learnerId: learner.id })),
      );
  });
}
