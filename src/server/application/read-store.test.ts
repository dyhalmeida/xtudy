import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { reward } from "@/server/db/schema";
import { registerLearner } from "../../../tests/helpers/learners";
import { completeVideos } from "../../../tests/helpers/study";
import { createApplication } from "./application";
import type { Learner } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);

afterAll(() => connection.close());

/** 12:00 on Wednesday, 23 Dec 2026, in São Paulo. */
const wednesday = new Date("2026-12-23T15:00:00Z");

async function rewardNamed(learner: Learner, now: Date, name: string) {
  const store = await app.readStore(learner, now);
  const found = store.rewards.find((item) => item.name === name);
  if (!found) throw new Error(`No Reward named ${name}`);
  return found;
}

describe("readStore", () => {
  it("gives a new Learner the six starter Rewards with their prices and locks", async () => {
    const learner = await registerLearner(connection.db);

    const store = await app.readStore(learner, wednesday);

    expect(
      store.rewards.map(
        ({ name, icon, priceXp, minStudyMinutesToday, allowedWeekdays }) => ({
          name,
          icon,
          priceXp,
          minStudyMinutesToday,
          allowedWeekdays,
        }),
      ),
    ).toEqual([
      {
        name: "Um episódio de anime",
        icon: "tv",
        priceXp: 60,
        minStudyMinutesToday: 30,
        allowedWeekdays: null,
      },
      {
        name: "Uma hora de videogame",
        icon: "gamepad",
        priceXp: 120,
        minStudyMinutesToday: 30,
        allowedWeekdays: null,
      },
      {
        name: "Dormir até mais tarde",
        icon: "bed",
        priceXp: 240,
        minStudyMinutesToday: null,
        allowedWeekdays: [0, 6],
      },
      {
        name: "Pedir delivery",
        icon: "bag",
        priceXp: 480,
        minStudyMinutesToday: null,
        allowedWeekdays: null,
      },
      {
        name: "Filme no cinema",
        icon: "clapperboard",
        priceXp: 600,
        minStudyMinutesToday: null,
        allowedWeekdays: null,
      },
      {
        name: "Upgrade do PC",
        icon: "monitor",
        priceXp: 12_000,
        minStudyMinutesToday: null,
        allowedWeekdays: null,
      },
    ]);
  });

  it("gives the starter Rewards only once, even to simultaneous first visits", async () => {
    const learner = await registerLearner(connection.db);

    const visits = await Promise.all(
      Array.from({ length: 6 }, () => app.readStore(learner, wednesday)),
    );

    for (const visit of visits) expect(visit.rewards).toHaveLength(6);
    const later = await app.readStore(learner, wednesday);
    expect(later.rewards).toHaveLength(6);
    expect(new Set(later.rewards.map((item) => item.id)).size).toBe(6);
  });

  it("never brings back a starter Reward the Learner deleted", async () => {
    const learner = await registerLearner(connection.db);
    const cinema = await rewardNamed(learner, wednesday, "Filme no cinema");

    // Deleting Rewards comes with a later ticket; until then, delete the row.
    await connection.db
      .delete(reward)
      .where(and(eq(reward.id, cinema.id), eq(reward.learnerId, learner.id)));

    const store = await app.readStore(learner, wednesday);
    expect(store.rewards.map((item) => item.name)).not.toContain(
      "Filme no cinema",
    );
    expect(store.rewards).toHaveLength(5);
  });

  it("keeps each Learner's Rewards apart", async () => {
    const first = await registerLearner(connection.db);
    const second = await registerLearner(connection.db);

    const [firstStore, secondStore] = await Promise.all([
      app.readStore(first, wednesday),
      app.readStore(second, wednesday),
    ]);

    const firstIds = new Set(firstStore.rewards.map((item) => item.id));
    expect(secondStore.rewards.some((item) => firstIds.has(item.id))).toBe(
      false,
    );
  });

  it("shows the XP Balance and what is missing for each Reward", async () => {
    const learner = await registerLearner(connection.db);
    await completeVideos(app, learner, wednesday, {
      minutes: [100],
      studyDay: "2026-12-22",
    });

    const store = await app.readStore(learner, wednesday);

    expect(store.totalXp).toBe(100);
    expect(store.xpBalance).toBe(100);
    const missing = Object.fromEntries(
      store.rewards.map((item) => [item.name, item.missingXp]),
    );
    expect(missing).toEqual({
      "Um episódio de anime": 0,
      "Uma hora de videogame": 20,
      "Dormir até mais tarde": 140,
      "Pedir delivery": 380,
      "Filme no cinema": 500,
      "Upgrade do PC": 11_900,
    });
  });
});
