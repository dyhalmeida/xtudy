import type { IRewardLock } from "@/components/reward-card/reward.types";
import type { RewardLockStatus } from "@/server/application/reward-locks";

/** pt-BR weekday names, from 0 for Sunday to 6 for Saturday. */
const WEEKDAY_NAMES = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];

/** Monday first, so a weekend reads "sábado e domingo". */
const fromMonday = (weekday: number): number => (weekday + 6) % 7;

const listFormat = new Intl.ListFormat("pt-BR", {
  style: "long",
  type: "conjunction",
});

/** A Reward Lock as the Reward card shows it. */
export function describeRewardLock(lock: RewardLockStatus): IRewardLock {
  if (lock.kind === "study_minutes_today") {
    const goal = `Estude ${lock.minutes} min hoje`;
    return {
      label: lock.isMet ? goal : `${goal} (faltam ${lock.minutesLeft} min)`,
      isMet: lock.isMet,
    };
  }

  const names = lock.weekdays
    .toSorted((first, second) => fromMonday(first) - fromMonday(second))
    .map((weekday) => WEEKDAY_NAMES[weekday] ?? String(weekday));
  return { label: `Só ${listFormat.format(names)}`, isMet: lock.isMet };
}
