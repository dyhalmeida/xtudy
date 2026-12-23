import { describe, expect, it } from "vitest";
import { computeStreaks } from "./streak";

const TODAY = "2026-12-23";

describe("computeStreaks", () => {
  it("is zero for a Learner who never studied", () => {
    expect(computeStreaks({ studyDays: [], today: TODAY })).toEqual({
      current: 0,
      best: 0,
    });
  });

  it("counts the Study Days in a row ending today", () => {
    expect(
      computeStreaks({
        studyDays: ["2026-12-21", "2026-12-22", TODAY],
        today: TODAY,
      }),
    ).toEqual({ current: 3, best: 3 });
  });

  it("keeps a Streak that reached yesterday while today has no Study Day yet", () => {
    expect(
      computeStreaks({
        studyDays: ["2026-12-21", "2026-12-22"],
        today: TODAY,
      }),
    ).toEqual({ current: 2, best: 2 });
  });

  it("breaks the Streak once a whole day passes with no Study Day", () => {
    expect(
      computeStreaks({
        studyDays: ["2026-12-19", "2026-12-20", "2026-12-21"],
        today: TODAY,
      }),
    ).toEqual({ current: 0, best: 3 });
  });

  it("starts again after a gap and keeps the best run apart", () => {
    expect(
      computeStreaks({
        studyDays: [
          "2026-12-10",
          "2026-12-11",
          "2026-12-12",
          "2026-12-13",
          "2026-12-22",
          TODAY,
        ],
        today: TODAY,
      }),
    ).toEqual({ current: 2, best: 4 });
  });

  it("counts a single Study Day today as a Streak of one", () => {
    expect(computeStreaks({ studyDays: [TODAY], today: TODAY })).toEqual({
      current: 1,
      best: 1,
    });
  });

  it("does not depend on the order or repetition of the days", () => {
    expect(
      computeStreaks({
        studyDays: [TODAY, "2026-12-21", "2026-12-22", "2026-12-22"],
        today: TODAY,
      }),
    ).toEqual({ current: 3, best: 3 });
  });

  it("crosses month and year boundaries", () => {
    expect(
      computeStreaks({
        studyDays: ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"],
        today: "2027-01-02",
      }),
    ).toEqual({ current: 4, best: 4 });
  });

  it("ignores Study Days after today", () => {
    expect(
      computeStreaks({ studyDays: [TODAY, "2026-12-24"], today: TODAY }),
    ).toEqual({ current: 1, best: 1 });
  });

  describe("with Rest Days", () => {
    it("lets a Rest Day preserve the Streak without adding to it", () => {
      expect(
        computeStreaks({
          studyDays: ["2026-12-20", "2026-12-22", TODAY],
          restDays: ["2026-12-21"],
          today: TODAY,
        }),
      ).toEqual({ current: 3, best: 3 });
    });

    it("keeps a Streak alive through a Rest Day today or yesterday", () => {
      expect(
        computeStreaks({
          studyDays: ["2026-12-21", "2026-12-22"],
          restDays: [TODAY],
          today: TODAY,
        }),
      ).toEqual({ current: 2, best: 2 });
      expect(
        computeStreaks({
          studyDays: ["2026-12-20", "2026-12-21"],
          restDays: ["2026-12-22"],
          today: TODAY,
        }),
      ).toEqual({ current: 2, best: 2 });
    });

    it("still breaks the Streak after a Rest Day with nothing behind it", () => {
      expect(
        computeStreaks({
          studyDays: ["2026-12-19", "2026-12-20"],
          restDays: ["2026-12-21"],
          today: TODAY,
        }),
      ).toEqual({ current: 0, best: 2 });
    });

    it("does not count Rest Days on their own as a Streak", () => {
      expect(
        computeStreaks({
          studyDays: [],
          restDays: ["2026-12-21", "2026-12-22"],
          today: TODAY,
        }),
      ).toEqual({ current: 0, best: 0 });
    });

    it("ignores Rest Days scheduled after today", () => {
      expect(
        computeStreaks({
          studyDays: ["2026-12-22"],
          restDays: ["2026-12-25"],
          today: TODAY,
        }),
      ).toEqual({ current: 1, best: 1 });
    });

    it("counts a day that is both a Study Day and a Rest Day once", () => {
      expect(
        computeStreaks({
          studyDays: ["2026-12-22", TODAY],
          restDays: [TODAY],
          today: TODAY,
        }),
      ).toEqual({ current: 2, best: 2 });
    });
  });
});
