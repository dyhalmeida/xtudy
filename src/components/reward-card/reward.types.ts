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
