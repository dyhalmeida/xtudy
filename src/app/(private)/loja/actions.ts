"use server";

import { refresh } from "next/cache";

import type { TRewardPurchaseState } from "@/components/reward-card/reward.types";
import { requireSignedIn } from "@/server/auth/session";

/**
 * Buys a Reward from its card. The server checks the Reward Locks and the XP
 * Balance again, whatever the card showed.
 */
export async function purchaseRewardFromStore(
  rewardId: string,
  _state: TRewardPurchaseState,
  _formData: FormData,
): Promise<TRewardPurchaseState> {
  const { learner, application } = await requireSignedIn();
  const result = await application.purchaseReward(learner, new Date(), {
    rewardId,
  });

  // The XP Balance, every card and the history may have changed, and a
  // refusal also means the page showed something out of date.
  refresh();
  switch (result.status) {
    case "purchased":
      return { status: "purchased" };
    case "insufficient_xp":
      return { status: "insufficient_xp", missingXp: result.missingXp };
    default:
      return { status: result.status };
  }
}

/**
 * Cancels a Purchase from the history, from a form with `purchaseId`. A
 * refusal, such as the day having ended, shows once the page refreshes.
 */
export async function cancelPurchaseFromStore(
  formData: FormData,
): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const purchaseId = formData.get("purchaseId");
  await application.cancelPurchase(learner, new Date(), {
    purchaseId: typeof purchaseId === "string" ? purchaseId : "",
  });
  refresh();
}
