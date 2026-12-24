import { reward } from "@/server/db/schema";

/** Longest name a Learner can give to a Reward. */
export const MAX_REWARD_NAME_LENGTH = 80;
/** Highest price in XP of a Reward. Far above anything worth saving up for. */
export const MAX_REWARD_PRICE_XP = 1_000_000;
/** The most Study Time a Reward Lock can ask for: a whole day. */
export const MAX_REWARD_LOCK_MINUTES = 1440;

/** What is wrong with the data of a Reward. */
export type RewardIssue =
  | "name_required"
  | "name_too_long"
  | "name_invalid"
  | "icon_invalid"
  | "price_invalid"
  | "minutes_invalid"
  | "weekdays_invalid";

/** The data of a Reward as a Learner gives it, before any check. */
export type RewardInput = {
  name: string;
  icon: string;
  priceXp: number;
  /** Reward Lock: minutes of Study Time needed today, or null for none. */
  minStudyMinutesToday: number | null;
  /** Reward Lock: 0 for Sunday to 6 for Saturday, or null for any day. */
  allowedWeekdays: number[] | null;
};

export type ValidReward = {
  name: string;
  icon: (typeof reward.icon.enumValues)[number];
  priceXp: number;
  minStudyMinutesToday: number | null;
  allowedWeekdays: number[] | null;
};

export type RewardValidation =
  { ok: true; value: ValidReward } | { ok: false; issues: RewardIssue[] };

function isWholeNumberBetween(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

/**
 * Checks the data of a Reward and returns it as it is stored: the name
 * trimmed and the weekdays sorted without repeats. Lists every problem found,
 * so a form can show them all at once.
 */
export function validateRewardInput(input: RewardInput): RewardValidation {
  const issues: RewardIssue[] = [];

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name === "") issues.push("name_required");
  else if (name.length > MAX_REWARD_NAME_LENGTH) issues.push("name_too_long");
  // PostgreSQL text cannot hold a NUL character.
  else if (name.includes("\u0000")) issues.push("name_invalid");

  const icon = reward.icon.enumValues.find((value) => value === input.icon);
  if (icon === undefined) issues.push("icon_invalid");

  if (!isWholeNumberBetween(input.priceXp, 1, MAX_REWARD_PRICE_XP)) {
    issues.push("price_invalid");
  }

  const minutes = input.minStudyMinutesToday;
  if (
    minutes !== null &&
    !isWholeNumberBetween(minutes, 1, MAX_REWARD_LOCK_MINUTES)
  ) {
    issues.push("minutes_invalid");
  }

  const weekdays = input.allowedWeekdays;
  if (
    weekdays !== null &&
    (!Array.isArray(weekdays) ||
      weekdays.length === 0 ||
      !weekdays.every((day) => isWholeNumberBetween(day, 0, 6)))
  ) {
    issues.push("weekdays_invalid");
  }

  if (issues.length > 0 || icon === undefined) return { ok: false, issues };
  return {
    ok: true,
    value: {
      name,
      icon,
      priceXp: input.priceXp,
      minStudyMinutesToday: minutes,
      allowedWeekdays:
        weekdays && [...new Set(weekdays)].toSorted((a, b) => a - b),
    },
  };
}
