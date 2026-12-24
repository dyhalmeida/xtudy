import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { reward } from "@/server/db/schema";
import { registerLearner } from "../../../tests/helpers/learners";
import { completeVideos } from "../../../tests/helpers/study";
import { createApplication } from "./application";
import type { Learner } from "./learner";
import type { RewardInput } from "./reward-input";
import { studyDayOf } from "./study-day";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);

afterAll(() => connection.close());

/** 12:00 on Wednesday, 23 Dec 2026, in São Paulo. */
const wednesday = new Date("2026-12-23T15:00:00Z");
const thursday = new Date("2026-12-24T15:00:00Z");

const BOOK: RewardInput = {
  name: "Um livro novo",
  icon: "gift",
  priceXp: 90,
  minStudyMinutesToday: null,
  allowedWeekdays: null,
};

async function storeOf(learner: Learner, now = wednesday) {
  return app.readStore(learner, now);
}

async function starter(learner: Learner, name: string, now = wednesday) {
  const found = (await storeOf(learner, now)).rewards.find(
    (item) => item.name === name,
  );
  if (!found) throw new Error(`No Reward named ${name}`);
  return found;
}

async function created(learner: Learner, input: RewardInput) {
  const result = await app.createReward(learner, wednesday, input);
  if (result.status !== "created") throw new Error(result.status);
  return result.rewardId;
}

async function withXp(learner: Learner, minutes: number) {
  await completeVideos(app, learner, wednesday, {
    minutes: [minutes],
    studyDay: studyDayOf(wednesday),
  });
}

describe("createReward", () => {
  it("adds a Reward with a name, an icon and a price to the Store", async () => {
    const learner = await registerLearner(connection.db);

    const id = await created(learner, BOOK);

    const store = await storeOf(learner);
    const book = store.rewards.find((item) => item.id === id);
    expect(book).toMatchObject({
      name: "Um livro novo",
      icon: "gift",
      priceXp: 90,
      minStudyMinutesToday: null,
      allowedWeekdays: null,
      locks: [],
    });
    expect(store.rewards).toHaveLength(7);
  });

  it("trims the name", async () => {
    const learner = await registerLearner(connection.db);

    const id = await created(learner, { ...BOOK, name: "  Sorvete  " });

    expect(
      (await app.readReward(learner, wednesday, { rewardId: id }))?.name,
    ).toBe("Sorvete");
  });

  it.each<[string, Partial<RewardInput>]>([
    ["minutes", { minStudyMinutesToday: 45 }],
    ["weekdays", { allowedWeekdays: [6, 0] }],
    ["both", { minStudyMinutesToday: 20, allowedWeekdays: [5, 6, 5] }],
  ])("keeps the locks of a Reward with %s", async (_label, locks) => {
    const learner = await registerLearner(connection.db);

    const id = await created(learner, { ...BOOK, ...locks });

    const saved = await app.readReward(learner, wednesday, { rewardId: id });
    expect(saved?.minStudyMinutesToday).toBe(
      locks.minStudyMinutesToday ?? null,
    );
    const weekdays = locks.allowedWeekdays;
    expect(saved?.allowedWeekdays).toEqual(
      weekdays ? [...new Set(weekdays)].toSorted() : null,
    );
  });

  it("applies both locks together when buying", async () => {
    const learner = await registerLearner(connection.db);
    await withXp(learner, 200);
    // Wednesday is 3: a study-minutes lock the Learner met, but not the weekday.
    const id = await created(learner, {
      ...BOOK,
      minStudyMinutesToday: 30,
      allowedWeekdays: [0, 6],
    });

    const refused = await app.purchaseReward(learner, wednesday, {
      rewardId: id,
    });

    expect(refused).toMatchObject({
      status: "locked",
      locks: [
        expect.objectContaining({ isMet: true }),
        expect.objectContaining({ isMet: false }),
      ],
    });
  });

  it.each<[string, Partial<RewardInput>, string]>([
    ["an empty name", { name: "   " }, "name_required"],
    ["a name over 80 characters", { name: "a".repeat(81) }, "name_too_long"],
    ["a name with a NUL character", { name: "a\u0000b" }, "name_invalid"],
    ["an unknown icon", { icon: "rocket" }, "icon_invalid"],
    ["a price of zero", { priceXp: 0 }, "price_invalid"],
    ["a negative price", { priceXp: -5 }, "price_invalid"],
    ["a fractional price", { priceXp: 10.5 }, "price_invalid"],
    ["a price that is not a number", { priceXp: Number.NaN }, "price_invalid"],
    ["a price beyond the maximum", { priceXp: 2 ** 40 }, "price_invalid"],
    ["zero minutes", { minStudyMinutesToday: 0 }, "minutes_invalid"],
    ["fractional minutes", { minStudyMinutesToday: 2.5 }, "minutes_invalid"],
    [
      "more minutes than a day",
      { minStudyMinutesToday: 1441 },
      "minutes_invalid",
    ],
    ["a weekday above 6", { allowedWeekdays: [7] }, "weekdays_invalid"],
    ["a negative weekday", { allowedWeekdays: [-1] }, "weekdays_invalid"],
    ["a fractional weekday", { allowedWeekdays: [1.5] }, "weekdays_invalid"],
    ["an empty weekday list", { allowedWeekdays: [] }, "weekdays_invalid"],
  ])("refuses %s", async (_label, change, issue) => {
    const learner = await registerLearner(connection.db);

    const result = await app.createReward(learner, wednesday, {
      ...BOOK,
      ...change,
    });

    expect(result).toEqual({ status: "invalid", issues: [issue] });
    expect(await storeOf(learner)).toMatchObject({
      rewards: expect.not.arrayContaining([
        expect.objectContaining({ name: BOOK.name }),
      ]),
    });
  });

  it("reports every problem at once", async () => {
    const learner = await registerLearner(connection.db);

    const result = await app.createReward(learner, wednesday, {
      ...BOOK,
      name: "",
      priceXp: 0,
    });

    expect(result).toEqual({
      status: "invalid",
      issues: ["name_required", "price_invalid"],
    });
  });

  it("gives the starter Rewards first, so none appears after the Learner's own", async () => {
    const learner = await registerLearner(connection.db);

    await created(learner, BOOK);
    const first = await storeOf(learner);

    expect(first.rewards).toHaveLength(7);
    expect(await storeOf(learner)).toEqual(first);
  });
});

describe("updateReward", () => {
  it("changes every field of a Reward, locks included", async () => {
    const learner = await registerLearner(connection.db);
    const id = await created(learner, {
      ...BOOK,
      minStudyMinutesToday: 30,
      allowedWeekdays: [6],
    });

    const result = await app.updateReward(learner, wednesday, {
      rewardId: id,
      name: "Dois livros",
      icon: "bag",
      priceXp: 150,
      minStudyMinutesToday: null,
      allowedWeekdays: [0, 6],
    });

    expect(result).toEqual({ status: "updated" });
    expect(await app.readReward(learner, wednesday, { rewardId: id })).toEqual({
      id,
      name: "Dois livros",
      icon: "bag",
      priceXp: 150,
      minStudyMinutesToday: null,
      allowedWeekdays: [0, 6],
    });
  });

  it("edits a starter Reward", async () => {
    const learner = await registerLearner(connection.db);
    const anime = await starter(learner, "Um episódio de anime");

    await app.updateReward(learner, wednesday, {
      rewardId: anime.id,
      name: "Dois episódios de anime",
      icon: "tv",
      priceXp: 100,
      minStudyMinutesToday: null,
      allowedWeekdays: null,
    });

    const store = await storeOf(learner);
    expect(store.rewards.map((item) => item.name)).toContain(
      "Dois episódios de anime",
    );
    expect(store.rewards.map((item) => item.name)).not.toContain(
      "Um episódio de anime",
    );
  });

  it("refuses invalid data and leaves the Reward as it was", async () => {
    const learner = await registerLearner(connection.db);
    const id = await created(learner, BOOK);

    const result = await app.updateReward(learner, wednesday, {
      rewardId: id,
      ...BOOK,
      priceXp: 0,
    });

    expect(result).toEqual({ status: "invalid", issues: ["price_invalid"] });
    expect(
      (await app.readReward(learner, wednesday, { rewardId: id }))?.priceXp,
    ).toBe(90);
  });

  it("does not find an identifier that is not one", async () => {
    const learner = await registerLearner(connection.db);

    expect(
      await app.updateReward(learner, wednesday, { rewardId: "x", ...BOOK }),
    ).toEqual({ status: "reward_not_found" });
  });
});

describe("deleteReward", () => {
  it("deletes a Reward the Learner made", async () => {
    const learner = await registerLearner(connection.db);
    const id = await created(learner, BOOK);

    expect(
      await app.deleteReward(learner, wednesday, { rewardId: id }),
    ).toEqual({ status: "deleted" });

    expect(
      await app.readReward(learner, wednesday, { rewardId: id }),
    ).toBeNull();
    expect(
      await app.deleteReward(learner, wednesday, { rewardId: id }),
    ).toEqual({ status: "reward_not_found" });
  });

  it("never brings a deleted starter Reward back, not even with a new sign-in or a new day", async () => {
    const learner = await registerLearner(connection.db);
    const anime = await starter(learner, "Um episódio de anime");
    const cinema = await starter(learner, "Filme no cinema");

    await app.deleteReward(learner, wednesday, { rewardId: anime.id });
    await app.deleteReward(learner, wednesday, { rewardId: cinema.id });

    const names = async (now: Date, who: Learner) =>
      (await storeOf(who, now)).rewards.map((item) => item.name);
    const expected = [
      "Uma hora de videogame",
      "Dormir até mais tarde",
      "Pedir delivery",
      "Upgrade do PC",
    ].toSorted();
    expect((await names(wednesday, learner)).toSorted()).toEqual(expected);
    // Another day.
    expect((await names(thursday, learner)).toSorted()).toEqual(expected);
    // A new sign-in hands the application the same Learner again.
    const signedInAgain: Learner = { id: learner.id };
    expect((await names(thursday, signedInAgain)).toSorted()).toEqual(expected);
    // Even a Learner who deleted every starter Reward gets none back.
    for (const item of (await storeOf(learner, thursday)).rewards) {
      await app.deleteReward(learner, thursday, { rewardId: item.id });
    }
    expect(
      (await storeOf(signedInAgain, new Date("2027-03-01T12:00:00Z"))).rewards,
    ).toEqual([]);
  });

  it("keeps the starter Rewards of a Learner who made their own Reward first", async () => {
    const learner = await registerLearner(connection.db);
    await created(learner, BOOK);
    const anime = await starter(learner, "Um episódio de anime");

    await app.deleteReward(learner, wednesday, { rewardId: anime.id });

    const store = await storeOf(learner, thursday);
    expect(store.rewards.map((item) => item.name)).not.toContain(
      "Um episódio de anime",
    );
    expect(store.rewards).toHaveLength(6);
  });
});

describe("Purchases of a Reward that changes", () => {
  it("keeps the original name and price after the Reward is edited", async () => {
    const learner = await registerLearner(connection.db);
    await withXp(learner, 700);
    const delivery = await starter(learner, "Pedir delivery");
    await app.purchaseReward(learner, wednesday, { rewardId: delivery.id });

    await app.updateReward(learner, wednesday, {
      rewardId: delivery.id,
      name: "Pizza",
      icon: "bag",
      priceXp: 999,
      minStudyMinutesToday: null,
      allowedWeekdays: null,
    });

    const store = await storeOf(learner);
    expect(store.purchases).toHaveLength(1);
    expect(store.purchases[0]).toMatchObject({
      itemName: "Pedir delivery",
      pricePaidXp: 480,
    });
    expect(store.xpBalance).toBe(220);
  });

  it("keeps the original name and price after the Reward is deleted", async () => {
    const learner = await registerLearner(connection.db);
    await withXp(learner, 700);
    const delivery = await starter(learner, "Pedir delivery");
    await app.purchaseReward(learner, wednesday, { rewardId: delivery.id });

    await app.deleteReward(learner, wednesday, { rewardId: delivery.id });

    const store = await storeOf(learner);
    expect(store.purchases[0]).toMatchObject({
      itemName: "Pedir delivery",
      pricePaidXp: 480,
      cancelledAt: null,
    });
    expect(store.xpBalance).toBe(220);
  });

  it("refunds the price that was paid when a same-day Purchase is cancelled after the Reward was edited", async () => {
    const learner = await registerLearner(connection.db);
    await withXp(learner, 700);
    const delivery = await starter(learner, "Pedir delivery");
    const bought = await app.purchaseReward(learner, wednesday, {
      rewardId: delivery.id,
    });
    if (bought.status !== "purchased") throw new Error(bought.status);
    await app.updateReward(learner, wednesday, {
      rewardId: delivery.id,
      name: "Pizza",
      icon: "bag",
      priceXp: 999,
      minStudyMinutesToday: null,
      allowedWeekdays: null,
    });

    const cancelled = await app.cancelPurchase(learner, wednesday, {
      purchaseId: bought.purchase.id,
    });

    expect(cancelled).toEqual({
      status: "cancelled",
      refundedXp: 480,
      xpBalance: 700,
    });
  });

  it("refunds a same-day Purchase whose Reward was deleted", async () => {
    const learner = await registerLearner(connection.db);
    await withXp(learner, 700);
    const delivery = await starter(learner, "Pedir delivery");
    const bought = await app.purchaseReward(learner, wednesday, {
      rewardId: delivery.id,
    });
    if (bought.status !== "purchased") throw new Error(bought.status);
    await app.deleteReward(learner, wednesday, { rewardId: delivery.id });

    const cancelled = await app.cancelPurchase(learner, wednesday, {
      purchaseId: bought.purchase.id,
    });

    expect(cancelled).toMatchObject({ status: "cancelled", xpBalance: 700 });
  });
});

describe("Rewards of another Learner", () => {
  it("are neither seen, changed nor deleted", async () => {
    const owner = await registerLearner(connection.db);
    const other = await registerLearner(connection.db);
    const id = await created(owner, BOOK);
    await storeOf(other);

    expect(await app.readReward(other, wednesday, { rewardId: id })).toBeNull();
    expect((await storeOf(other)).rewards.map((item) => item.id)).not.toContain(
      id,
    );
    expect(
      await app.updateReward(other, wednesday, {
        rewardId: id,
        ...BOOK,
        name: "Roubado",
      }),
    ).toEqual({ status: "reward_not_found" });
    expect(await app.deleteReward(other, wednesday, { rewardId: id })).toEqual({
      status: "reward_not_found",
    });

    expect(
      await app.readReward(owner, wednesday, { rewardId: id }),
    ).toMatchObject({ name: "Um livro novo" });
  });

  it("are not touched when a Learner deletes their own", async () => {
    const owner = await registerLearner(connection.db);
    const other = await registerLearner(connection.db);
    const ownerStarter = await starter(owner, "Pedir delivery");
    await storeOf(other);

    await app.deleteReward(other, wednesday, { rewardId: ownerStarter.id });

    expect(await storeOf(owner)).toMatchObject({
      rewards: expect.arrayContaining([
        expect.objectContaining({ id: ownerStarter.id }),
      ]),
    });
  });
});

describe("the reward_icon enum", () => {
  it("is what the form offers", async () => {
    const { REWARD_ICONS } = await import(
      "@/components/reward-icon/reward-icons"
    );
    expect([...REWARD_ICONS].toSorted()).toEqual(
      [...reward.icon.enumValues].toSorted(),
    );
  });
});
