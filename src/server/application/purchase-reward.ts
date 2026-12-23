import { and, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { purchase, reward } from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";
import { lockLearnerForPurchases, toPurchaseRecord } from "./purchase-ledger";
import type { PurchaseRecord } from "./read-store";
import { checkRewardLocks, type RewardLockStatus } from "./reward-locks";
import { readStudyToday } from "./store-day";
import { sumXp } from "./xp-ledger";

export type RewardPurchaseResult =
  | { status: "purchased"; purchase: PurchaseRecord; xpBalance: number }
  | { status: "reward_not_found" }
  /** A Reward Lock is not met now. `locks` lists every lock of the Reward. */
  | { status: "locked"; locks: RewardLockStatus[] }
  | { status: "insufficient_xp"; missingXp: number; xpBalance: number };

/**
 * Trades XP Balance for one of the Learner's Rewards at its current price.
 * Locks and balance are checked again here, whatever the Store showed. The
 * Learner's Purchases run one at a time, so simultaneous ones never take the
 * XP Balance below zero.
 */
export async function purchaseReward(
  db: Database,
  learner: Learner,
  now: Date,
  input: { rewardId: string },
): Promise<RewardPurchaseResult> {
  if (!isCatalogId(input.rewardId)) return { status: "reward_not_found" };

  return db.transaction(async (tx) => {
    await lockLearnerForPurchases(tx, learner);

    const [found] = await tx
      .select({
        id: reward.id,
        name: reward.name,
        priceXp: reward.priceXp,
        minStudyMinutesToday: reward.minStudyMinutesToday,
        allowedWeekdays: reward.allowedWeekdays,
      })
      .from(reward)
      .where(
        and(eq(reward.id, input.rewardId), eq(reward.learnerId, learner.id)),
      );
    if (!found) return { status: "reward_not_found" };

    const today = await readStudyToday(tx, learner, now);
    const locks = checkRewardLocks(found, today);
    if (locks.some((lock) => !lock.isMet)) return { status: "locked", locks };

    const { xpBalance } = await sumXp(tx, learner);
    if (found.priceXp > xpBalance) {
      return {
        status: "insufficient_xp",
        missingXp: found.priceXp - xpBalance,
        xpBalance,
      };
    }

    const [created] = await tx
      .insert(purchase)
      .values({
        learnerId: learner.id,
        kind: "reward",
        rewardId: found.id,
        itemName: found.name,
        pricePaidXp: found.priceXp,
        purchasedAt: now,
        purchaseDay: today.day,
      })
      .returning();
    if (!created) throw new Error("The Purchase was not recorded");

    return {
      status: "purchased",
      purchase: toPurchaseRecord(created, today.day),
      xpBalance: xpBalance - found.priceXp,
    };
  });
}
