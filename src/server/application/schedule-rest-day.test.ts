import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { registerLearner } from "../../../tests/helpers/learners";
import { completeVideos } from "../../../tests/helpers/study";
import { createApplication } from "./application";
import type { Learner } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);

afterAll(() => connection.close());

/** Noon in São Paulo on a day, which is 15:00 UTC. */
function noonOf(day: string): Date {
  return new Date(`${day}T15:00:00Z`);
}

/** 12:00 on Wednesday, 23 Dec 2026, in São Paulo. */
const wednesday = noonOf("2026-12-23");

/**
 * A new Learner who studied on Tuesday, 22 Dec 2026, and bought `count` Rest
 * Days on Wednesday.
 */
async function learnerWithRestDays(count: number): Promise<Learner> {
  const learner = await registerLearner(connection.db);
  await completeVideos(app, learner, wednesday, {
    minutes: [600],
    studyDay: "2026-12-22",
  });
  for (let index = 0; index < count; index++) {
    const bought = await app.purchaseRestDay(learner, wednesday);
    if (bought.status !== "purchased") throw new Error(bought.status);
  }
  return learner;
}

async function restDaysOf(learner: Learner, now: Date) {
  return (await app.readStore(learner, now)).restDays;
}

describe("scheduleRestDay", () => {
  it("schedules a Rest Day in stock for today", async () => {
    const learner = await learnerWithRestDays(1);

    const result = await app.scheduleRestDay(learner, wednesday, {
      day: "2026-12-23",
    });

    expect(result).toEqual({ status: "scheduled", day: "2026-12-23" });
    expect(await restDaysOf(learner, wednesday)).toMatchObject({
      inStock: 1,
      readyToSchedule: 0,
      scheduledDays: ["2026-12-23"],
    });
  });

  it("schedules a Rest Day for a future date", async () => {
    const learner = await learnerWithRestDays(1);

    expect(
      await app.scheduleRestDay(learner, wednesday, { day: "2027-01-15" }),
    ).toEqual({ status: "scheduled", day: "2027-01-15" });
    expect((await restDaysOf(learner, wednesday)).scheduledDays).toEqual([
      "2027-01-15",
    ]);
  });

  it("refuses a day that is over in São Paulo", async () => {
    const learner = await learnerWithRestDays(1);
    const lastSecondOfWednesday = new Date("2026-12-24T02:59:59Z");
    const startOfThursday = new Date("2026-12-24T03:00:00Z");

    expect(
      await app.scheduleRestDay(learner, wednesday, { day: "2026-12-22" }),
    ).toEqual({ status: "day_in_past", today: "2026-12-23" });
    expect(
      await app.scheduleRestDay(learner, startOfThursday, {
        day: "2026-12-23",
      }),
    ).toEqual({ status: "day_in_past", today: "2026-12-24" });
    expect(
      await app.scheduleRestDay(learner, lastSecondOfWednesday, {
        day: "2026-12-23",
      }),
    ).toEqual({ status: "scheduled", day: "2026-12-23" });
  });

  it("refuses a date that is not a calendar day", async () => {
    const learner = await learnerWithRestDays(1);

    for (const day of ["2027-02-30", "amanhã", "2027-1-5", ""]) {
      expect(await app.scheduleRestDay(learner, wednesday, { day })).toEqual({
        status: "invalid_day",
      });
    }
    expect((await restDaysOf(learner, wednesday)).readyToSchedule).toBe(1);
  });

  it("refuses when no Rest Day in stock is free to schedule", async () => {
    const learner = await learnerWithRestDays(1);
    const withoutStock = await learnerWithRestDays(0);
    await app.scheduleRestDay(learner, wednesday, { day: "2026-12-23" });

    expect(
      await app.scheduleRestDay(learner, wednesday, { day: "2027-01-15" }),
    ).toEqual({ status: "no_rest_day_ready" });
    expect(
      await app.scheduleRestDay(withoutStock, wednesday, {
        day: "2027-01-15",
      }),
    ).toEqual({ status: "no_rest_day_ready" });
  });

  it("refuses a day that is already a Study Day", async () => {
    const learner = await learnerWithRestDays(1);
    await completeVideos(app, learner, wednesday, {
      minutes: [10],
      studyDay: "2026-12-23",
    });

    expect(
      await app.scheduleRestDay(learner, wednesday, { day: "2026-12-23" }),
    ).toEqual({ status: "day_already_studied" });
  });

  it("keeps Rest Days at least 7 days apart, before and after", async () => {
    const learner = await learnerWithRestDays(2);
    await app.scheduleRestDay(learner, wednesday, { day: "2026-12-30" });

    for (const day of ["2026-12-24", "2026-12-30", "2027-01-05"]) {
      expect(await app.scheduleRestDay(learner, wednesday, { day })).toEqual({
        status: "too_close",
        conflictingDay: "2026-12-30",
        spacingDays: 7,
      });
    }
    expect(
      await app.scheduleRestDay(learner, wednesday, { day: "2027-01-06" }),
    ).toEqual({ status: "scheduled", day: "2027-01-06" });
  });

  it("accepts a day exactly 7 days before another Rest Day", async () => {
    const learner = await learnerWithRestDays(2);
    await app.scheduleRestDay(learner, wednesday, { day: "2026-12-30" });

    expect(
      await app.scheduleRestDay(learner, wednesday, { day: "2026-12-23" }),
    ).toEqual({ status: "scheduled", day: "2026-12-23" });
    expect((await restDaysOf(learner, wednesday)).scheduledDays).toEqual([
      "2026-12-23",
      "2026-12-30",
    ]);
  });

  it("counts a used Rest Day in the 7-day rule", async () => {
    const learner = await learnerWithRestDays(2);
    await app.scheduleRestDay(learner, wednesday, { day: "2026-12-23" });
    const saturday = noonOf("2026-12-26");

    expect(
      await app.scheduleRestDay(learner, saturday, { day: "2026-12-29" }),
    ).toEqual({
      status: "too_close",
      conflictingDay: "2026-12-23",
      spacingDays: 7,
    });
    expect(
      await app.scheduleRestDay(learner, saturday, { day: "2026-12-30" }),
    ).toEqual({ status: "scheduled", day: "2026-12-30" });
  });

  it("returns the Rest Day to stock when the Learner studies on its day", async () => {
    const learner = await learnerWithRestDays(1);
    await app.scheduleRestDay(learner, wednesday, { day: "2026-12-23" });

    await completeVideos(app, learner, wednesday, {
      minutes: [5],
      studyDay: "2026-12-23",
    });

    expect(await restDaysOf(learner, wednesday)).toMatchObject({
      inStock: 1,
      readyToSchedule: 1,
      scheduledDays: [],
    });
    // It no longer counts in the 7-day rule either.
    expect(
      await app.scheduleRestDay(learner, wednesday, { day: "2026-12-26" }),
    ).toEqual({ status: "scheduled", day: "2026-12-26" });
  });

  it("returns the Rest Day to stock when a completion is logged for it the next day", async () => {
    const learner = await learnerWithRestDays(1);
    await app.scheduleRestDay(learner, wednesday, { day: "2026-12-23" });
    const thursday = noonOf("2026-12-24");
    expect((await restDaysOf(learner, thursday)).scheduledDays).toEqual([
      "2026-12-23",
    ]);

    await completeVideos(app, learner, thursday, {
      minutes: [5],
      studyDay: "2026-12-23",
    });

    expect(await restDaysOf(learner, thursday)).toMatchObject({
      inStock: 1,
      readyToSchedule: 1,
      scheduledDays: [],
    });
  });

  it("uses up a Rest Day once the day after it ends with no completion on it", async () => {
    const learner = await learnerWithRestDays(1);
    await app.scheduleRestDay(learner, wednesday, { day: "2026-12-23" });

    // On Thursday a completion can still be logged for Wednesday.
    expect((await restDaysOf(learner, noonOf("2026-12-24"))).inStock).toBe(1);
    const friday = new Date("2026-12-25T03:00:00Z");
    expect(await restDaysOf(learner, friday)).toMatchObject({
      inStock: 0,
      readyToSchedule: 0,
      scheduledDays: [],
    });
    // The stock has room again.
    expect(await app.purchaseRestDay(learner, friday)).toMatchObject({
      status: "purchased",
    });
  });

  it("only schedules the Learner's own Rest Days and ignores others' in the 7-day rule", async () => {
    const learner = await learnerWithRestDays(1);
    const other = await learnerWithRestDays(1);
    await app.scheduleRestDay(other, wednesday, { day: "2026-12-24" });

    expect(
      await app.scheduleRestDay(learner, wednesday, { day: "2026-12-25" }),
    ).toEqual({ status: "scheduled", day: "2026-12-25" });
    expect((await restDaysOf(other, wednesday)).scheduledDays).toEqual([
      "2026-12-24",
    ]);
    expect(
      await app.scheduleRestDay(other, wednesday, { day: "2027-01-15" }),
    ).toEqual({ status: "no_rest_day_ready" });
  });

  it("never lets simultaneous schedules break the 7-day rule", async () => {
    const learner = await learnerWithRestDays(2);

    const results = await Promise.all([
      app.scheduleRestDay(learner, wednesday, { day: "2026-12-24" }),
      app.scheduleRestDay(learner, wednesday, { day: "2026-12-26" }),
    ]);

    expect(results.map((item) => item.status).sort()).toEqual([
      "scheduled",
      "too_close",
    ]);
    expect((await restDaysOf(learner, wednesday)).scheduledDays).toHaveLength(
      1,
    );
  });
});
