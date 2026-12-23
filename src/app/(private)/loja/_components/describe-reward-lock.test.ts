import { describe, expect, it } from "vitest";
import { describeRewardLock } from "./describe-reward-lock";

describe("describeRewardLock", () => {
  it("says how many minutes of study are still missing today", () => {
    expect(
      describeRewardLock({
        kind: "study_minutes_today",
        minutes: 30,
        minutesLeft: 12,
        isMet: false,
      }),
    ).toEqual({ label: "Estude 30 min hoje (faltam 12 min)", isMet: false });
    expect(
      describeRewardLock({
        kind: "study_minutes_today",
        minutes: 30,
        minutesLeft: 0,
        isMet: true,
      }),
    ).toEqual({ label: "Estude 30 min hoje", isMet: true });
  });

  it("names the allowed weekdays from Monday on", () => {
    expect(
      describeRewardLock({ kind: "weekdays", weekdays: [0, 6], isMet: false }),
    ).toEqual({ label: "Só sábado e domingo", isMet: false });
    expect(
      describeRewardLock({
        kind: "weekdays",
        weekdays: [5, 1, 3],
        isMet: true,
      }),
    ).toEqual({ label: "Só segunda, quarta e sexta", isMet: true });
    expect(
      describeRewardLock({ kind: "weekdays", weekdays: [2], isMet: true }),
    ).toEqual({ label: "Só terça", isMet: true });
  });
});
