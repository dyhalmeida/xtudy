import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import { addDays } from "@/lib/calendar-day";
import { connectDatabase } from "@/server/db/client";
import { reward } from "@/server/db/schema";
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

/** Gives the Learner XP studied the day before, so no lock counts it. */
async function earnXpYesterday(
  learner: Learner,
  now: Date,
  xp: number,
): Promise<void> {
  await completeVideos(app, learner, now, {
    minutes: [xp],
    studyDay: addDays(studyDayOf(now), -1),
  });
}

async function rewardId(
  learner: Learner,
  now: Date,
  name: string,
): Promise<string> {
  const store = await app.readStore(learner, now);
  const found = store.rewards.find((item) => item.name === name);
  if (!found) throw new Error(`No Reward named ${name}`);
  return found.id;
}

describe("purchaseReward", () => {
  it("debits the XP Balance and leaves Total XP alone", async () => {
    const learner = await registerLearner(connection.db);
    await earnXpYesterday(learner, wednesday, 700);
    const cinema = await rewardId(learner, wednesday, "Filme no cinema");

    const result = await app.purchaseReward(learner, wednesday, {
      rewardId: cinema,
    });

    expect(result).toMatchObject({ status: "purchased", xpBalance: 100 });
    expect(await app.readXp(learner, wednesday)).toEqual({
      totalXp: 700,
      xpBalance: 100,
    });
    const store = await app.readStore(learner, wednesday);
    expect(store.purchases).toEqual([
      expect.objectContaining({
        kind: "reward",
        itemName: "Filme no cinema",
        pricePaidXp: 600,
        purchaseDay: "2026-12-23",
        purchasedAt: wednesday,
        cancelledAt: null,
        canCancel: true,
      }),
    ]);
  });

  it("lets the Learner buy the same Reward again", async () => {
    const learner = await registerLearner(connection.db);
    await earnXpYesterday(learner, wednesday, 1_000);
    const delivery = await rewardId(learner, wednesday, "Pedir delivery");

    const first = await app.purchaseReward(learner, wednesday, {
      rewardId: delivery,
    });
    const second = await app.purchaseReward(learner, wednesday, {
      rewardId: delivery,
    });

    expect(first.status).toBe("purchased");
    expect(second).toMatchObject({ status: "purchased", xpBalance: 40 });
  });

  it("refuses a Reward the XP Balance does not cover and says how much is missing", async () => {
    const learner = await registerLearner(connection.db);
    await earnXpYesterday(learner, wednesday, 450);
    const cinema = await rewardId(learner, wednesday, "Filme no cinema");

    const result = await app.purchaseReward(learner, wednesday, {
      rewardId: cinema,
    });

    expect(result).toEqual({
      status: "insufficient_xp",
      missingXp: 150,
      xpBalance: 450,
    });
    const store = await app.readStore(learner, wednesday);
    expect(store.xpBalance).toBe(450);
    expect(store.purchases).toEqual([]);
  });

  it("keeps the name and price paid when the Reward changes later", async () => {
    const learner = await registerLearner(connection.db);
    await earnXpYesterday(learner, wednesday, 600);
    const cinema = await rewardId(learner, wednesday, "Filme no cinema");
    await app.purchaseReward(learner, wednesday, { rewardId: cinema });

    // Editing Rewards comes with a later ticket; until then, change the row.
    await connection.db
      .update(reward)
      .set({ name: "Cinema com pipoca", priceXp: 900 })
      .where(eq(reward.id, cinema));

    const store = await app.readStore(learner, wednesday);
    expect(store.purchases).toEqual([
      expect.objectContaining({
        itemName: "Filme no cinema",
        pricePaidXp: 600,
      }),
    ]);
    expect(store.xpBalance).toBe(0);
  });

  describe("minutes studied today", () => {
    it("locks a Reward until today's Study Time reaches its minimum", async () => {
      const learner = await registerLearner(connection.db);
      await earnXpYesterday(learner, wednesday, 500);
      await completeVideos(app, learner, wednesday, {
        minutes: [29],
        studyDay: "2026-12-23",
      });
      const anime = await rewardId(learner, wednesday, "Um episódio de anime");

      const store = await app.readStore(learner, wednesday);
      expect(store.rewards.find((item) => item.id === anime)).toMatchObject({
        missingXp: 0,
        canBuy: false,
        locks: [
          {
            kind: "study_minutes_today",
            minutes: 30,
            minutesLeft: 1,
            isMet: false,
          },
        ],
      });
      expect(
        await app.purchaseReward(learner, wednesday, { rewardId: anime }),
      ).toEqual({
        status: "locked",
        locks: [
          {
            kind: "study_minutes_today",
            minutes: 30,
            minutesLeft: 1,
            isMet: false,
          },
        ],
      });

      // The lock is checked again at the moment of purchase.
      await completeVideos(app, learner, wednesday, {
        minutes: [1],
        studyDay: "2026-12-23",
      });
      expect(
        await app.purchaseReward(learner, wednesday, { rewardId: anime }),
      ).toMatchObject({ status: "purchased" });
    });

    it("counts only the Study Time of today in São Paulo", async () => {
      const learner = await registerLearner(connection.db);
      const lateTuesday = new Date("2026-12-23T02:59:59Z");
      const midnight = new Date("2026-12-23T03:00:00Z");
      await completeVideos(app, learner, lateTuesday, {
        minutes: [120],
        studyDay: "2026-12-22",
      });
      const videogame = await rewardId(
        learner,
        lateTuesday,
        "Uma hora de videogame",
      );

      // Completed at 00:00 for yesterday: it is not today's Study Time.
      await completeVideos(app, learner, midnight, {
        minutes: [40],
        studyDay: "2026-12-22",
      });

      expect(
        await app.purchaseReward(learner, midnight, { rewardId: videogame }),
      ).toEqual({
        status: "locked",
        locks: [
          {
            kind: "study_minutes_today",
            minutes: 30,
            minutesLeft: 30,
            isMet: false,
          },
        ],
      });
      expect(
        await app.purchaseReward(learner, lateTuesday, { rewardId: videogame }),
      ).toMatchObject({ status: "purchased" });
    });
  });

  describe("allowed weekdays", () => {
    const sleepIn = "Dormir até mais tarde";

    it.each([
      ["Friday 23:59:59", "2026-12-26T02:59:59Z", false],
      ["Saturday 00:00", "2026-12-26T03:00:00Z", true],
      ["Sunday 23:59:59", "2026-12-28T02:59:59Z", true],
      ["Monday 00:00", "2026-12-28T03:00:00Z", false],
    ])(
      "on %s in São Paulo, allows it: %s",
      async (_label, instant, allowed) => {
        const now = new Date(instant);
        const learner = await registerLearner(connection.db);
        await earnXpYesterday(learner, now, 300);
        const id = await rewardId(learner, now, sleepIn);

        const store = await app.readStore(learner, now);
        expect(store.rewards.find((item) => item.id === id)).toMatchObject({
          canBuy: allowed,
          locks: [{ kind: "weekdays", weekdays: [0, 6], isMet: allowed }],
        });

        const result = await app.purchaseReward(learner, now, { rewardId: id });
        expect(result.status).toBe(allowed ? "purchased" : "locked");
      },
    );
  });

  it("never lets simultaneous Purchases take the XP Balance below zero", async () => {
    const learner = await registerLearner(connection.db);
    await earnXpYesterday(learner, wednesday, 1_000);
    const delivery = await rewardId(learner, wednesday, "Pedir delivery");
    const cinema = await rewardId(learner, wednesday, "Filme no cinema");

    const results = await Promise.all([
      ...Array.from({ length: 4 }, () =>
        app.purchaseReward(learner, wednesday, { rewardId: delivery }),
      ),
      ...Array.from({ length: 4 }, () =>
        app.purchaseReward(learner, wednesday, { rewardId: cinema }),
      ),
    ]);

    const purchased = results.filter((item) => item.status === "purchased");
    const refused = results.filter((item) => item.status === "insufficient_xp");
    expect(purchased.length).toBeGreaterThanOrEqual(1);
    expect(purchased.length + refused.length).toBe(8);

    const store = await app.readStore(learner, wednesday);
    const spent = store.purchases.reduce(
      (sum, item) => sum + item.pricePaidXp,
      0,
    );
    expect(store.purchases).toHaveLength(purchased.length);
    expect(spent).toBeLessThanOrEqual(1_000);
    expect(store.xpBalance).toBe(1_000 - spent);
    expect(store.xpBalance).toBeGreaterThanOrEqual(0);
    // Whatever went through, nothing else still fits.
    expect(store.xpBalance).toBeLessThan(480);
  });

  it("only buys the Learner's own Rewards", async () => {
    const owner = await registerLearner(connection.db);
    const other = await registerLearner(connection.db);
    await earnXpYesterday(other, wednesday, 1_000);
    const ownersCinema = await rewardId(owner, wednesday, "Filme no cinema");

    expect(
      await app.purchaseReward(other, wednesday, { rewardId: ownersCinema }),
    ).toEqual({ status: "reward_not_found" });
    expect(
      await app.purchaseReward(other, wednesday, { rewardId: "not-a-reward" }),
    ).toEqual({ status: "reward_not_found" });

    expect((await app.readStore(other, wednesday)).purchases).toEqual([]);
    expect((await app.readStore(owner, wednesday)).purchases).toEqual([]);
  });
});
