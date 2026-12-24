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
/** 23:59:59 on Wednesday, 23 Dec 2026, in São Paulo. */
const lateWednesday = new Date("2026-12-24T02:59:59Z");
/** 00:00 on Thursday, 24 Dec 2026, in São Paulo. */
const thursday = new Date("2026-12-24T03:00:00Z");

/** A Learner with `xp` studied yesterday who bought the cinema at `now`. */
async function learnerWhoBoughtCinema(
  now: Date,
  xp = 1_000,
): Promise<{ learner: Learner; purchaseId: string }> {
  const learner = await registerLearner(connection.db);
  await completeVideos(app, learner, now, {
    minutes: [xp],
    studyDay: addDays(studyDayOf(now), -1),
  });
  const store = await app.readStore(learner, now);
  const cinema = store.rewards.find((item) => item.name === "Filme no cinema");
  if (!cinema) throw new Error("No cinema Reward");
  const bought = await app.purchaseReward(learner, now, {
    rewardId: cinema.id,
  });
  if (bought.status !== "purchased") throw new Error(bought.status);
  return { learner, purchaseId: bought.purchase.id };
}

describe("cancelPurchase", () => {
  it("refunds the full price on the day of the Purchase and keeps it in the history", async () => {
    const { learner, purchaseId } = await learnerWhoBoughtCinema(wednesday);

    const result = await app.cancelPurchase(learner, lateWednesday, {
      purchaseId,
    });

    expect(result).toEqual({
      status: "cancelled",
      refundedXp: 600,
      xpBalance: 1_000,
    });
    expect(await app.readXp(learner, lateWednesday)).toEqual({
      totalXp: 1_000,
      xpBalance: 1_000,
    });
    const store = await app.readStore(learner, lateWednesday);
    expect(store.purchases).toEqual([
      expect.objectContaining({
        id: purchaseId,
        itemName: "Filme no cinema",
        pricePaidXp: 600,
        purchaseDay: "2026-12-23",
        cancelledAt: lateWednesday,
        canCancel: false,
      }),
    ]);
  });

  it("refuses once the day of the Purchase ends in São Paulo", async () => {
    const { learner, purchaseId } = await learnerWhoBoughtCinema(wednesday);

    expect(
      (await app.readStore(learner, thursday)).purchases[0]?.canCancel,
    ).toBe(false);
    expect(await app.cancelPurchase(learner, thursday, { purchaseId })).toEqual(
      { status: "cancellation_closed" },
    );
    expect((await app.readXp(learner, thursday)).xpBalance).toBe(400);
  });

  it("cancels a Purchase only once, even when asked twice at the same time", async () => {
    const { learner, purchaseId } = await learnerWhoBoughtCinema(wednesday);

    const results = await Promise.all([
      app.cancelPurchase(learner, wednesday, { purchaseId }),
      app.cancelPurchase(learner, wednesday, { purchaseId }),
    ]);
    const again = await app.cancelPurchase(learner, wednesday, { purchaseId });

    expect(results.map((item) => item.status).sort()).toEqual([
      "already_cancelled",
      "cancelled",
    ]);
    expect(again).toEqual({ status: "already_cancelled" });
    expect((await app.readXp(learner, wednesday)).xpBalance).toBe(1_000);
  });

  it("lets the refunded XP be spent again", async () => {
    const { learner, purchaseId } = await learnerWhoBoughtCinema(
      wednesday,
      600,
    );
    await app.cancelPurchase(learner, wednesday, { purchaseId });

    const store = await app.readStore(learner, wednesday);
    const cinema = store.rewards.find(
      (item) => item.name === "Filme no cinema",
    );
    expect(cinema?.canBuy).toBe(true);
  });

  it("only cancels the Learner's own Purchases", async () => {
    const { learner: owner, purchaseId } =
      await learnerWhoBoughtCinema(wednesday);
    const other = await registerLearner(connection.db);

    expect(await app.cancelPurchase(other, wednesday, { purchaseId })).toEqual({
      status: "purchase_not_found",
    });
    expect(
      await app.cancelPurchase(other, wednesday, { purchaseId: "nope" }),
    ).toEqual({ status: "purchase_not_found" });
    expect((await app.readXp(owner, wednesday)).xpBalance).toBe(400);
    expect((await app.readStore(owner, wednesday)).purchases[0]).toMatchObject({
      cancelledAt: null,
      canCancel: true,
    });
  });
});

describe("cancelPurchase of a Rest Day", () => {
  /** A Learner who bought a Rest Day at `now` and scheduled it for `day`. */
  async function learnerWhoScheduledRestDay(
    now: Date,
    day: string | null,
  ): Promise<{ learner: Learner; purchaseId: string }> {
    const learner = await registerLearner(connection.db);
    await completeVideos(app, learner, now, {
      minutes: [300],
      studyDay: addDays(studyDayOf(now), -1),
    });
    const bought = await app.purchaseRestDay(learner, now);
    if (bought.status !== "purchased") throw new Error(bought.status);
    if (day !== null) {
      const scheduled = await app.scheduleRestDay(learner, now, { day });
      if (scheduled.status !== "scheduled") throw new Error(scheduled.status);
    }
    return { learner, purchaseId: bought.purchase.id };
  }

  it("refunds an unused Rest Day on the day it was bought and drops its schedule", async () => {
    const { learner, purchaseId } = await learnerWhoScheduledRestDay(
      wednesday,
      "2026-12-23",
    );

    expect(
      await app.cancelPurchase(learner, lateWednesday, { purchaseId }),
    ).toEqual({ status: "cancelled", refundedXp: 240, xpBalance: 300 });
    expect(
      (await app.readStore(learner, lateWednesday)).restDays,
    ).toMatchObject({ inStock: 0, readyToSchedule: 0, scheduledDays: [] });
    const consistency = await app.readConsistency(learner, lateWednesday);
    expect(consistency.days.some((day) => day.isRestDay)).toBe(false);
  });

  it("refuses once the day it was bought ends, even when it is unused", async () => {
    const { learner, purchaseId } = await learnerWhoScheduledRestDay(
      wednesday,
      "2026-12-31",
    );

    expect(await app.cancelPurchase(learner, thursday, { purchaseId })).toEqual(
      { status: "cancellation_closed" },
    );
    expect((await app.readStore(learner, thursday)).restDays.inStock).toBe(1);
    expect((await app.readXp(learner, thursday)).xpBalance).toBe(60);
  });

  it("refuses a used Rest Day", async () => {
    const { learner, purchaseId } = await learnerWhoScheduledRestDay(
      wednesday,
      "2026-12-23",
    );
    const friday = new Date("2026-12-25T15:00:00Z");

    expect(await app.cancelPurchase(learner, friday, { purchaseId })).toEqual({
      status: "rest_day_used",
    });
    expect((await app.readXp(learner, friday)).xpBalance).toBe(60);
  });
});
