import { asc, desc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { purchase, reward } from "@/server/db/schema";
import type { Learner } from "./learner";
import { checkRewardLocks, type RewardLockStatus } from "./reward-locks";
import { seedStarterRewards } from "./starter-rewards";
import { readStudyToday } from "./store-day";
import { type LearnerXp, sumXp } from "./xp-ledger";

export type RewardIcon = (typeof reward.icon.enumValues)[number];

export type StoreReward = {
  id: string;
  name: string;
  icon: RewardIcon;
  priceXp: number;
  minStudyMinutesToday: number | null;
  /** 0 for Sunday to 6 for Saturday, or null for any day. */
  allowedWeekdays: number[] | null;
  /** Each Reward Lock, checked against now. */
  locks: RewardLockStatus[];
  /** XP still missing to afford it, 0 when the XP Balance covers it. */
  missingXp: number;
  /** Affordable and with every lock met. */
  canBuy: boolean;
};

export type PurchaseRecord = {
  id: string;
  kind: (typeof purchase.kind.enumValues)[number];
  /** The name of what was bought, as it was at that moment. */
  itemName: string;
  pricePaidXp: number;
  purchasedAt: Date;
  /** The day in São Paulo it was made, as `YYYY-MM-DD`. */
  purchaseDay: string;
  cancelledAt: Date | null;
  /** Not cancelled yet, and still the day it was made. */
  canCancel: boolean;
};

export type Store = LearnerXp & {
  /** Today in São Paulo, as `YYYY-MM-DD`. */
  today: string;
  /** Study Time logged for today so far. */
  studyTimeSecondsToday: number;
  /** Cheapest first. */
  rewards: StoreReward[];
  /** The Purchase history, newest first, cancellations included. */
  purchases: PurchaseRecord[];
};

/**
 * Everything the Store shows: the XP Balance, each Reward with what still
 * stands between the Learner and buying it, and the Purchase history. The
 * first visit gives the Learner the starter Rewards.
 */
export async function readStore(
  db: Database,
  learner: Learner,
  now: Date,
): Promise<Store> {
  await seedStarterRewards(db, learner, now);

  const [xp, today, rewards, purchases] = await Promise.all([
    sumXp(db, learner),
    readStudyToday(db, learner, now),
    db
      .select({
        id: reward.id,
        name: reward.name,
        icon: reward.icon,
        priceXp: reward.priceXp,
        minStudyMinutesToday: reward.minStudyMinutesToday,
        allowedWeekdays: reward.allowedWeekdays,
      })
      .from(reward)
      .where(eq(reward.learnerId, learner.id))
      .orderBy(asc(reward.priceXp), asc(reward.name), asc(reward.id)),
    db
      .select({
        id: purchase.id,
        kind: purchase.kind,
        itemName: purchase.itemName,
        pricePaidXp: purchase.pricePaidXp,
        purchasedAt: purchase.purchasedAt,
        purchaseDay: purchase.purchaseDay,
        cancelledAt: purchase.cancelledAt,
      })
      .from(purchase)
      .where(eq(purchase.learnerId, learner.id))
      .orderBy(desc(purchase.purchasedAt), desc(purchase.id)),
  ]);

  return {
    ...xp,
    today: today.day,
    studyTimeSecondsToday: today.studyTimeSeconds,
    rewards: rewards.map((item) => {
      const locks = checkRewardLocks(item, today);
      const missingXp = Math.max(item.priceXp - xp.xpBalance, 0);
      return {
        ...item,
        locks,
        missingXp,
        canBuy: missingXp === 0 && locks.every((lock) => lock.isMet),
      };
    }),
    purchases: purchases.map((item) => ({
      ...item,
      canCancel: item.cancelledAt === null && item.purchaseDay === today.day,
    })),
  };
}
