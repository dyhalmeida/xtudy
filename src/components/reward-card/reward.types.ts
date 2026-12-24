export type TRewardIcon =
  "tv" | "gamepad" | "bed" | "bag" | "clapperboard" | "monitor" | "gift";

/** A Reward Lock, already checked against today, such as "Só sábado e domingo". */
export interface IRewardLock {
  label: string;
  isMet: boolean;
}

export interface IReward {
  name: string;
  icon: TRewardIcon;
  priceXp: number;
  locks: IRewardLock[];
}

/** What happened to the last attempt to buy a Reward from its card. */
export type TRewardPurchaseState =
  | { status: "idle" }
  | { status: "purchased" }
  /** A Reward Lock stopped it, though the card showed none pending. */
  | { status: "locked" }
  | { status: "insufficient_xp"; missingXp: number }
  | { status: "reward_not_found" }
  | { status: "failed" };

/** Buys the Reward the card shows. */
export type TRewardPurchaseAction = (
  state: TRewardPurchaseState,
  formData: FormData,
) => Promise<TRewardPurchaseState>;
