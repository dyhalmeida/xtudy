import { eq } from "drizzle-orm";
import { learner as learnerTable, type purchase } from "@/server/db/schema";
import { type Learner, LearnerNotFoundError } from "./learner";
import type { PurchaseRecord } from "./read-store";
import type { Transaction } from "./xp-ledger";

/**
 * Locks the Learner's row until the transaction ends. Every operation that
 * spends or refunds XP takes this lock first, so a Learner's Purchases and
 * cancellations run one at a time and each sees the XP Balance the previous
 * one left.
 */
export async function lockLearnerForPurchases(
  tx: Transaction,
  learner: Learner,
): Promise<void> {
  const [row] = await tx
    .select({ id: learnerTable.id })
    .from(learnerTable)
    .where(eq(learnerTable.id, learner.id))
    .for("update");
  if (!row) throw new LearnerNotFoundError(learner);
}

/** A Purchase as the history shows it, on a given day in São Paulo. */
export function toPurchaseRecord(
  row: typeof purchase.$inferSelect,
  today: string,
): PurchaseRecord {
  return {
    id: row.id,
    kind: row.kind,
    itemName: row.itemName,
    pricePaidXp: row.pricePaidXp,
    purchasedAt: row.purchasedAt,
    purchaseDay: row.purchaseDay,
    cancelledAt: row.cancelledAt,
    canCancel: row.cancelledAt === null && row.purchaseDay === today,
  };
}
