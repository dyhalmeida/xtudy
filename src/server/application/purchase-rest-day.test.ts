import { afterAll, describe, expect, inject, it } from "vitest";
import { addDays } from "@/lib/calendar-day";
import { connectDatabase } from "@/server/db/client";
import { registerLearner } from "../../../tests/helpers/learners";
import { completeVideos } from "../../../tests/helpers/study";
import { createApplication } from "./application";
import type { Learner } from "./learner";
import { studyDayOf } from "./study-day";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);

afterAll(() => connection.close());

/** 12:00 on Wednesday, 23 Dec 2026, in São Paulo. */
const wednesday = new Date("2026-12-23T15:00:00Z");

/** A new Learner with `xp` earned the day before `now`, up to 2,000. */
async function learnerWithXp(now: Date, xp: number): Promise<Learner> {
  const learner = await registerLearner(connection.db);
  // Videos last 24 hours at most, so large amounts take two of them.
  const minutes = xp > 1_000 ? [1_000, xp - 1_000] : [xp];
  await completeVideos(app, learner, now, {
    minutes,
    studyDay: addDays(studyDayOf(now), -1),
  });
  return learner;
}

describe("purchaseRestDay", () => {
  it("debits 240 XP and puts the Rest Day in stock", async () => {
    const learner = await learnerWithXp(wednesday, 300);

    const result = await app.purchaseRestDay(learner, wednesday);

    expect(result).toMatchObject({ status: "purchased", xpBalance: 60 });
    expect(await app.readXp(learner, wednesday)).toEqual({
      totalXp: 300,
      xpBalance: 60,
    });
    const store = await app.readStore(learner, wednesday);
    expect(store.restDays).toEqual({
      priceXp: 240,
      stockLimit: 2,
      inStock: 1,
      readyToSchedule: 1,
      scheduledDays: [],
    });
    expect(store.purchases).toEqual([
      expect.objectContaining({
        kind: "rest_day",
        itemName: "Dia de descanso",
        pricePaidXp: 240,
        purchaseDay: "2026-12-23",
        canCancel: true,
      }),
    ]);
  });

  it("refuses when the XP Balance does not cover it and says how much is missing", async () => {
    const learner = await learnerWithXp(wednesday, 200);

    expect(await app.purchaseRestDay(learner, wednesday)).toEqual({
      status: "insufficient_xp",
      missingXp: 40,
      xpBalance: 200,
    });
    expect((await app.readStore(learner, wednesday)).restDays.inStock).toBe(0);
  });

  it("refuses a third Rest Day while two are in stock", async () => {
    const learner = await learnerWithXp(wednesday, 1_000);
    await app.purchaseRestDay(learner, wednesday);
    await app.purchaseRestDay(learner, wednesday);

    expect(await app.purchaseRestDay(learner, wednesday)).toEqual({
      status: "stock_full",
      stockLimit: 2,
    });
    expect(await app.readXp(learner, wednesday)).toEqual({
      totalXp: 1_000,
      xpBalance: 520,
    });
  });

  it("sells one Rest Day when simultaneous Purchases reach the stock limit", async () => {
    const learner = await learnerWithXp(wednesday, 2_000);
    await app.purchaseRestDay(learner, wednesday);

    const results = await Promise.all(
      Array.from({ length: 4 }, () => app.purchaseRestDay(learner, wednesday)),
    );

    expect(results.filter((item) => item.status === "purchased")).toHaveLength(
      1,
    );
    expect(results.filter((item) => item.status === "stock_full")).toHaveLength(
      3,
    );
    expect((await app.readStore(learner, wednesday)).restDays.inStock).toBe(2);
    expect((await app.readXp(learner, wednesday)).xpBalance).toBe(1_520);
  });

  it("never lets simultaneous Purchases take the XP Balance below zero", async () => {
    const learner = await learnerWithXp(wednesday, 300);

    const results = await Promise.all([
      app.purchaseRestDay(learner, wednesday),
      app.purchaseRestDay(learner, wednesday),
    ]);

    expect(results.map((item) => item.status).sort()).toEqual([
      "insufficient_xp",
      "purchased",
    ]);
    expect((await app.readXp(learner, wednesday)).xpBalance).toBe(60);
  });

  it("keeps each Learner's stock apart", async () => {
    const full = await learnerWithXp(wednesday, 1_000);
    const other = await learnerWithXp(wednesday, 300);
    await app.purchaseRestDay(full, wednesday);
    await app.purchaseRestDay(full, wednesday);

    expect(await app.purchaseRestDay(other, wednesday)).toMatchObject({
      status: "purchased",
    });
    expect((await app.readStore(other, wednesday)).restDays.inStock).toBe(1);
    expect((await app.readStore(full, wednesday)).restDays.inStock).toBe(2);
  });
});
