import { and, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { purchase } from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";
import { lockLearnerForPurchases } from "./purchase-ledger";
import { readOwnedRestDays } from "./rest-days";
import { studyDayOf } from "./study-day";
import { sumXp } from "./xp-ledger";

export type PurchaseCancellationResult =
  | { status: "cancelled"; refundedXp: number; xpBalance: number }
  | { status: "purchase_not_found" }
  | { status: "already_cancelled" }
  /** A Rest Day whose day went by without study is spent for good. */
  | { status: "rest_day_used" }
  /** The day the Purchase was made, in São Paulo, is over. */
  | { status: "cancellation_closed" };

/**
 * Cancels one of the Learner's Purchases with a full refund. It works once,
 * and only on the day the Purchase was made in São Paulo. A Rest Day must
 * also be unused; cancelling it drops its schedule. The Purchase stays in the
 * history, marked as cancelled.
 */
export async function cancelPurchase(
  db: Database,
  learner: Learner,
  now: Date,
  input: { purchaseId: string },
): Promise<PurchaseCancellationResult> {
  if (!isCatalogId(input.purchaseId)) return { status: "purchase_not_found" };

  return db.transaction(async (tx) => {
    // Waits for any Purchase or cancellation of this Learner in progress.
    await lockLearnerForPurchases(tx, learner);

    const [found] = await tx
      .select({
        kind: purchase.kind,
        pricePaidXp: purchase.pricePaidXp,
        purchaseDay: purchase.purchaseDay,
        cancelledAt: purchase.cancelledAt,
      })
      .from(purchase)
      .where(
        and(
          eq(purchase.id, input.purchaseId),
          eq(purchase.learnerId, learner.id),
        ),
      );
    if (!found) return { status: "purchase_not_found" };
    if (found.cancelledAt !== null) return { status: "already_cancelled" };
    const today = studyDayOf(now);
    if (found.kind === "rest_day") {
      const owned = await readOwnedRestDays(tx, learner, today);
      const restDay = owned.find(
        (item) => item.purchaseId === input.purchaseId,
      );
      if (restDay?.isUsed) return { status: "rest_day_used" };
    }
    if (found.purchaseDay !== today) {
      return { status: "cancellation_closed" };
    }

    await tx
      .update(purchase)
      .set({ cancelledAt: now })
      .where(eq(purchase.id, input.purchaseId));
    const { xpBalance } = await sumXp(tx, learner);
    return { status: "cancelled", refundedXp: found.pricePaidXp, xpBalance };
  });
}
