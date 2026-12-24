"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import type { TPurchaseCancellationState } from "@/components/purchase-history/purchase.types";
import type {
  TRestDayPurchaseState,
  TRestDayScheduleState,
} from "@/components/rest-day-card/rest-day.types";
import type { TRewardPurchaseState } from "@/components/reward-card/reward.types";
import type { TRewardFormState } from "@/components/reward-form/reward-form.types";
import { requireSignedIn } from "@/server/auth/session";

import {
  describeRewardIssues,
  readRewardForm,
} from "./_components/reward-form-data";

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
 * Cancels a Purchase from the history, from a form with `purchaseId`, and
 * says why when it cannot, such as the day of the Purchase having ended.
 */
export async function cancelPurchaseFromStore(
  _state: TPurchaseCancellationState,
  formData: FormData,
): Promise<TPurchaseCancellationState> {
  const { learner, application } = await requireSignedIn();
  const purchaseId = formData.get("purchaseId");
  const result = await application.cancelPurchase(learner, new Date(), {
    purchaseId: typeof purchaseId === "string" ? purchaseId : "",
  });

  // The XP Balance and the history change, or the page was out of date.
  refresh();
  return { status: result.status };
}

/**
 * Buys a Rest Day from its card. The server checks the stock and the XP
 * Balance again, whatever the card showed.
 */
export async function purchaseRestDayFromStore(
  _state: TRestDayPurchaseState,
  _formData: FormData,
): Promise<TRestDayPurchaseState> {
  const { learner, application } = await requireSignedIn();
  const result = await application.purchaseRestDay(learner, new Date());

  // The XP Balance, the stock and the history change, or the page was out
  // of date.
  refresh();
  switch (result.status) {
    case "purchased":
      return { status: "purchased" };
    case "insufficient_xp":
      return { status: "insufficient_xp", missingXp: result.missingXp };
    default:
      return result;
  }
}

/**
 * Schedules a Rest Day in stock for the form's `day`, and says why when it
 * cannot, such as another Rest Day within 7 days.
 */
export async function scheduleRestDayFromStore(
  _state: TRestDayScheduleState,
  formData: FormData,
): Promise<TRestDayScheduleState> {
  const { learner, application } = await requireSignedIn();
  const day = formData.get("day");
  const result = await application.scheduleRestDay(learner, new Date(), {
    day: typeof day === "string" ? day : "",
  });

  // The scheduled days change, or the page was out of date.
  refresh();
  return result.status === "day_in_past" ? { status: "day_in_past" } : result;
}

/** The Store with the message for a code, so the Learner sees what happened. */
function backToStore(notice: string): never {
  redirect(`/loja?${new URLSearchParams({ aviso: notice })}`);
}

/** Creates a Reward from the form, or says what is wrong with it. */
export async function createRewardFromStore(
  _state: TRewardFormState,
  formData: FormData,
): Promise<TRewardFormState> {
  const { learner, application } = await requireSignedIn();
  const { values, input } = readRewardForm(formData);
  const result = await application.createReward(learner, new Date(), input);
  if (result.status === "invalid") {
    return {
      status: "invalid",
      errors: describeRewardIssues(result.issues),
      values,
    };
  }
  backToStore("recompensa-criada");
}

/** Saves the form's changes to the Reward named by its `rewardId`. */
export async function updateRewardFromStore(
  _state: TRewardFormState,
  formData: FormData,
): Promise<TRewardFormState> {
  const { learner, application } = await requireSignedIn();
  const { values, input } = readRewardForm(formData);
  const rewardId = formData.get("rewardId");
  const result = await application.updateReward(learner, new Date(), {
    ...input,
    rewardId: typeof rewardId === "string" ? rewardId : "",
  });
  if (result.status === "invalid") {
    return {
      status: "invalid",
      errors: describeRewardIssues(result.issues),
      values,
    };
  }
  if (result.status === "reward_not_found") {
    backToStore("recompensa-nao-encontrada");
  }
  backToStore("recompensa-salva");
}

/** Deletes the Reward named by the form's `rewardId`. */
export async function deleteRewardFromStore(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const rewardId = formData.get("rewardId");
  const result = await application.deleteReward(learner, new Date(), {
    rewardId: typeof rewardId === "string" ? rewardId : "",
  });
  backToStore(
    result.status === "deleted"
      ? "recompensa-excluida"
      : "recompensa-nao-encontrada",
  );
}
