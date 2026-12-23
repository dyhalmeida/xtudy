import type { Database } from "@/server/db/client";
import { purchase } from "@/server/db/schema";
import type { Learner } from "./learner";
import { lockLearnerForPurchases, toPurchaseRecord } from "./purchase-ledger";
import type { PurchaseRecord } from "./read-store";
import {
  REST_DAY_ITEM_NAME,
  REST_DAY_PRICE_XP,
  REST_DAY_STOCK_LIMIT,
  readOwnedRestDays,
} from "./rest-days";
import { studyDayOf } from "./study-day";
import { sumXp } from "./xp-ledger";

export type RestDayPurchaseResult =
  | { status: "purchased"; purchase: PurchaseRecord; xpBalance: number }
  /** The Learner already owns as many unused Rest Days as the stock holds. */
  | { status: "stock_full"; stockLimit: number }
  | { status: "insufficient_xp"; missingXp: number; xpBalance: number };

/**
 * Trades 240 XP of XP Balance for a Rest Day, which waits in stock until the
 * Learner schedules it. The Learner's Purchases run one at a time, so
 * simultaneous ones never exceed the stock or take the balance below zero.
 */
export async function purchaseRestDay(
  db: Database,
  learner: Learner,
  now: Date,
): Promise<RestDayPurchaseResult> {
  return db.transaction(async (tx) => {
    await lockLearnerForPurchases(tx, learner);

    const today = studyDayOf(now);
    const owned = await readOwnedRestDays(tx, learner, today);
    if (owned.filter((item) => !item.isUsed).length >= REST_DAY_STOCK_LIMIT) {
      return { status: "stock_full", stockLimit: REST_DAY_STOCK_LIMIT };
    }

    const { xpBalance } = await sumXp(tx, learner);
    if (REST_DAY_PRICE_XP > xpBalance) {
      return {
        status: "insufficient_xp",
        missingXp: REST_DAY_PRICE_XP - xpBalance,
        xpBalance,
      };
    }

    const [created] = await tx
      .insert(purchase)
      .values({
        learnerId: learner.id,
        kind: "rest_day",
        itemName: REST_DAY_ITEM_NAME,
        pricePaidXp: REST_DAY_PRICE_XP,
        purchasedAt: now,
        purchaseDay: today,
      })
      .returning();
    if (!created) throw new Error("The Purchase was not recorded");

    return {
      status: "purchased",
      purchase: toPurchaseRecord(created, today),
      xpBalance: xpBalance - REST_DAY_PRICE_XP,
    };
  });
}
