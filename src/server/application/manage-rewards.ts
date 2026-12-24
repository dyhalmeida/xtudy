import { and, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { reward } from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";
import type { RewardIcon } from "./read-store";
import {
  type RewardInput,
  type RewardIssue,
  validateRewardInput,
} from "./reward-input";
import { seedStarterRewards } from "./starter-rewards";

export type CreateRewardResult =
  | { status: "created"; rewardId: string }
  | { status: "invalid"; issues: RewardIssue[] };

/**
 * Adds a Reward to the Learner's Store. The starter Rewards come first, so
 * they never show up later, in the middle of the Learner's own.
 */
export async function createReward(
  db: Database,
  learner: Learner,
  now: Date,
  input: RewardInput,
): Promise<CreateRewardResult> {
  const checked = validateRewardInput(input);
  if (!checked.ok) return { status: "invalid", issues: checked.issues };

  await seedStarterRewards(db, learner, now);
  const [created] = await db
    .insert(reward)
    .values({ ...checked.value, learnerId: learner.id })
    .returning({ id: reward.id });
  if (!created) throw new Error("The Reward was not created");
  return { status: "created", rewardId: created.id };
}

export type UpdateRewardResult =
  | { status: "updated" }
  | { status: "reward_not_found" }
  | { status: "invalid"; issues: RewardIssue[] };

/**
 * Changes one of the Learner's Rewards, starter or not. Every field is
 * replaced, locks included: a lock left out is removed. Purchases already
 * made keep the name and price they had.
 */
export async function updateReward(
  db: Database,
  learner: Learner,
  now: Date,
  input: RewardInput & { rewardId: string },
): Promise<UpdateRewardResult> {
  const checked = validateRewardInput(input);
  if (!checked.ok) return { status: "invalid", issues: checked.issues };
  if (!isCatalogId(input.rewardId)) return { status: "reward_not_found" };

  const updated = await db
    .update(reward)
    .set({ ...checked.value, updatedAt: now })
    .where(and(eq(reward.id, input.rewardId), eq(reward.learnerId, learner.id)))
    .returning({ id: reward.id });
  return updated.length > 0
    ? { status: "updated" }
    : { status: "reward_not_found" };
}

export type DeleteRewardResult =
  { status: "deleted" } | { status: "reward_not_found" };

/**
 * Deletes one of the Learner's Rewards, starter or not. Starter Rewards are
 * only given once, so a deleted one never returns. Past Purchases stay in the
 * history with their own name and price.
 */
export async function deleteReward(
  db: Database,
  learner: Learner,
  _now: Date,
  input: { rewardId: string },
): Promise<DeleteRewardResult> {
  if (!isCatalogId(input.rewardId)) return { status: "reward_not_found" };

  const deleted = await db
    .delete(reward)
    .where(and(eq(reward.id, input.rewardId), eq(reward.learnerId, learner.id)))
    .returning({ id: reward.id });
  return deleted.length > 0
    ? { status: "deleted" }
    : { status: "reward_not_found" };
}

export type EditableReward = {
  id: string;
  name: string;
  icon: RewardIcon;
  priceXp: number;
  minStudyMinutesToday: number | null;
  allowedWeekdays: number[] | null;
};

/** One of the Learner's Rewards, as the edit form needs it. */
export async function readReward(
  db: Database,
  learner: Learner,
  _now: Date,
  input: { rewardId: string },
): Promise<EditableReward | null> {
  if (!isCatalogId(input.rewardId)) return null;

  const [found] = await db
    .select({
      id: reward.id,
      name: reward.name,
      icon: reward.icon,
      priceXp: reward.priceXp,
      minStudyMinutesToday: reward.minStudyMinutesToday,
      allowedWeekdays: reward.allowedWeekdays,
    })
    .from(reward)
    .where(
      and(eq(reward.id, input.rewardId), eq(reward.learnerId, learner.id)),
    );
  return found ?? null;
}
