import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import {
  fictionalCourseMapContent,
  generateCourseMap,
} from "../../../tests/helpers/course-maps";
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

type Titled = { id: string; title: string };

/** Imports the fictional Course and returns its Lesson ids by title. */
async function importFictional(learner: Learner): Promise<Map<string, string>> {
  const now = noonOf("2026-12-01");
  const imported = await app.importCourseMap(learner, now, {
    content: fictionalCourseMapContent(),
  });
  if (imported.status !== "imported") throw new Error(imported.status);
  return lessonIdsOf(learner, imported.courseId);
}

/** Imports a generated Course with many Lessons, returned in Course order. */
async function importGenerated(learner: Learner, sourceId: string) {
  const imported = await app.importCourseMap(learner, noonOf("2026-12-01"), {
    content: JSON.stringify(
      generateCourseMap({
        sourceId,
        sections: 1,
        modulesPerSection: 1,
        lessonsPerModule: 12,
      }),
    ),
  });
  if (imported.status !== "imported") throw new Error(imported.status);
  return [...(await lessonIdsOf(learner, imported.courseId)).values()];
}

async function lessonIdsOf(learner: Learner, courseId: string) {
  const now = noonOf("2026-12-01");
  const ids = new Map<string, string>();
  const outline = await app.readCourse(learner, now, { courseId });
  const modules: Titled[] = (outline?.sections ?? []).flatMap(
    (section) => section.modules,
  );
  for (const module of modules) {
    const detail = await app.readCourseModule(learner, now, {
      courseId,
      moduleId: module.id,
    });
    for (const group of detail?.lessonGroups ?? []) {
      for (const item of group.lessons) ids.set(item.title, item.id);
    }
  }
  return ids;
}

/** Completes a Lesson for a Study Day, as the Learner would at `now`. */
async function complete(
  learner: Learner,
  lessonId: string | undefined,
  studyDay: string,
  now: Date,
) {
  const result = await app.completeLesson(learner, now, {
    lessonId: lessonId ?? "",
    studyDay,
  });
  if (result.status !== "completed") throw new Error(result.status);
}

// Study Time of the fictional Course: "Boas-vindas" 245 s, "Constelações
// principais" 1,290 s and "Checklist da noite" 610 s are videos; "Como ler uma
// carta celeste" is a text, "Aplicativos recomendados" a link.

describe("readConsistency", () => {
  it("is empty for a Learner who has not completed anything", async () => {
    const learner = await registerLearner(connection.db);

    const consistency = await app.readConsistency(
      learner,
      noonOf("2026-12-23"),
    );

    expect(consistency).toEqual({
      today: "2026-12-23",
      days: [],
      currentStreak: 0,
      bestStreak: 0,
      restDaysInStock: 0,
      restDayStockLimit: 2,
    });
  });

  it("sums the Study Time of every Lesson Completion on a Study Day", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    const now = noonOf("2026-12-23");
    await complete(learner, ids.get("Boas-vindas"), "2026-12-23", now);
    await complete(
      learner,
      ids.get("Constelações principais"),
      "2026-12-23",
      now,
    );

    const { days } = await app.readConsistency(learner, now);

    // 245 s + 1,290 s = 25 min 35 s, which is above 25 minutes.
    expect(days).toEqual([
      {
        date: "2026-12-23",
        studyMinutes: 26,
        isStudyDay: true,
        isRestDay: false,
      },
    ]);
  });

  it("still marks a Study Day that has only a text, a link or a quiz, at 0 minutes", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    const now = noonOf("2026-12-23");
    await complete(
      learner,
      ids.get("Como ler uma carta celeste"),
      "2026-12-23",
      now,
    );

    const consistency = await app.readConsistency(learner, now);

    expect(consistency.days).toEqual([
      {
        date: "2026-12-23",
        studyMinutes: 0,
        isStudyDay: true,
        isRestDay: false,
      },
    ]);
    expect(consistency.currentStreak).toBe(1);
  });

  it("rounds a Study Time up to the next minute, so a day is never placed below its level", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    const now = noonOf("2026-12-23");
    await complete(learner, ids.get("Boas-vindas"), "2026-12-23", now);

    const { days } = await app.readConsistency(learner, now);

    // 245 s is 4 min 5 s.
    expect(days[0]?.studyMinutes).toBe(5);
  });

  it("updates the panel and the Streak when a completion is logged for yesterday", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    const now = noonOf("2026-12-23");
    await complete(learner, ids.get("Boas-vindas"), "2026-12-23", now);
    const before = await app.readConsistency(learner, now);

    await complete(
      learner,
      ids.get("Constelações principais"),
      "2026-12-22",
      now,
    );
    const after = await app.readConsistency(learner, now);

    expect(before.currentStreak).toBe(1);
    expect(after.currentStreak).toBe(2);
    expect(after.bestStreak).toBe(2);
    expect(after.days.map((day) => day.date)).toEqual([
      "2026-12-22",
      "2026-12-23",
    ]);
  });

  it("keeps a Streak that reached yesterday while today has no completion", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    await complete(
      learner,
      ids.get("Boas-vindas"),
      "2026-12-21",
      noonOf("2026-12-21"),
    );
    await complete(
      learner,
      ids.get("Constelações principais"),
      "2026-12-22",
      noonOf("2026-12-22"),
    );

    const duringToday = await app.readConsistency(
      learner,
      noonOf("2026-12-23"),
    );
    const afterToday = await app.readConsistency(learner, noonOf("2026-12-24"));

    expect(duringToday.currentStreak).toBe(2);
    expect(afterToday.currentStreak).toBe(0);
    expect(afterToday.bestStreak).toBe(2);
  });

  it("counts every day of a long run, and keeps the best apart from the current", async () => {
    const learner = await registerLearner(connection.db);
    const lessons = await importGenerated(learner, "streak-run");
    // 5 days in a row, a gap, then 2 days.
    const days = [
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-22",
      "2026-12-23",
    ];
    for (const [index, day] of days.entries()) {
      await complete(learner, lessons[index], day, noonOf(day));
    }

    const consistency = await app.readConsistency(
      learner,
      noonOf("2026-12-23"),
    );

    expect(consistency.currentStreak).toBe(2);
    expect(consistency.bestStreak).toBe(5);
    expect(consistency.days).toHaveLength(7);
  });

  it("changes the day at midnight in São Paulo, not in UTC", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    // 22:00 on the 22nd in São Paulo, already the 23rd in UTC.
    const lateEvening = new Date("2026-12-23T01:00:00Z");
    await complete(learner, ids.get("Boas-vindas"), "2026-12-22", lateEvening);

    const stillThe22nd = await app.readConsistency(learner, lateEvening);
    const lastSecondOf22nd = await app.readConsistency(
      learner,
      new Date("2026-12-23T02:59:59Z"),
    );
    const firstSecondOf23rd = await app.readConsistency(
      learner,
      new Date("2026-12-23T03:00:00Z"),
    );

    expect(stillThe22nd.today).toBe("2026-12-22");
    expect(stillThe22nd.currentStreak).toBe(1);
    expect(lastSecondOf22nd.today).toBe("2026-12-22");
    expect(firstSecondOf23rd.today).toBe("2026-12-23");
    // The 22nd became yesterday: still current.
    expect(firstSecondOf23rd.currentStreak).toBe(1);
  });

  it("breaks the Streak when a second midnight in São Paulo passes", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    await complete(
      learner,
      ids.get("Boas-vindas"),
      "2026-12-22",
      noonOf("2026-12-22"),
    );

    // 23:59:59 on the 23rd in São Paulo is already the 24th in UTC.
    const lastSecondOf23rd = await app.readConsistency(
      learner,
      new Date("2026-12-24T02:59:59Z"),
    );
    const firstSecondOf24th = await app.readConsistency(
      learner,
      new Date("2026-12-24T03:00:00Z"),
    );

    expect(lastSecondOf23rd.currentStreak).toBe(1);
    expect(firstSecondOf24th.currentStreak).toBe(0);
    expect(firstSecondOf24th.bestStreak).toBe(1);
  });

  it("counts a completion made after midnight UTC on the São Paulo day it belongs to", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    // 23:30 on the 23rd in São Paulo is already the 24th in UTC.
    const now = new Date("2026-12-24T02:30:00Z");
    await complete(learner, ids.get("Boas-vindas"), "2026-12-23", now);

    const consistency = await app.readConsistency(learner, now);

    expect(consistency.today).toBe("2026-12-23");
    expect(consistency.days.map((day) => day.date)).toEqual(["2026-12-23"]);
  });

  it("returns only the last year of days, though the Streak looks further back", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await importFictional(learner);
    await complete(
      learner,
      ids.get("Boas-vindas"),
      "2025-01-10",
      noonOf("2025-01-10"),
    );
    await complete(
      learner,
      ids.get("Constelações principais"),
      "2026-12-23",
      noonOf("2026-12-23"),
    );

    const consistency = await app.readConsistency(
      learner,
      noonOf("2026-12-23"),
    );

    expect(consistency.days.map((day) => day.date)).toEqual(["2026-12-23"]);
    expect(consistency.bestStreak).toBe(1);
  });

  it("shows a Learner only their own days", async () => {
    const owner = await registerLearner(connection.db);
    const other = await registerLearner(connection.db);
    const ids = await importFictional(owner);
    const now = noonOf("2026-12-23");
    await complete(owner, ids.get("Boas-vindas"), "2026-12-23", now);

    const seen = await app.readConsistency(other, now);

    expect(seen.days).toEqual([]);
    expect(seen.currentStreak).toBe(0);
  });
});

describe("readConsistency with Rest Days", () => {
  /** Logs `minutes` of video for a Study Day, as the Learner would at `now`. */
  function study(learner: Learner, studyDay: string, now: Date, minutes = 10) {
    return completeVideos(app, learner, now, { minutes: [minutes], studyDay });
  }

  /**
   * A Learner who studied on Sunday 20 and Monday 21 Dec 2026, and on Monday
   * bought a Rest Day and scheduled it for `restDay`.
   */
  async function learnerResting(restDay: string): Promise<Learner> {
    const learner = await registerLearner(connection.db);
    const monday = noonOf("2026-12-21");
    await study(learner, "2026-12-20", monday, 500);
    await study(learner, "2026-12-21", monday);
    const bought = await app.purchaseRestDay(learner, monday);
    if (bought.status !== "purchased") throw new Error(bought.status);
    const scheduled = await app.scheduleRestDay(learner, monday, {
      day: restDay,
    });
    if (scheduled.status !== "scheduled") throw new Error(scheduled.status);
    return learner;
  }

  it("keeps the Streak over a Rest Day without adding the day to it", async () => {
    const learner = await learnerResting("2026-12-22");
    const wednesday = noonOf("2026-12-23");

    // Without the Rest Day, Tuesday would have ended the run.
    const beforeStudying = await app.readConsistency(learner, wednesday);
    expect(beforeStudying.currentStreak).toBe(2);
    expect(beforeStudying.bestStreak).toBe(2);

    await study(learner, "2026-12-23", wednesday);
    const afterStudying = await app.readConsistency(learner, wednesday);
    expect(afterStudying.currentStreak).toBe(3);
    expect(afterStudying.bestStreak).toBe(3);
  });

  it("marks past and scheduled Rest Days on the Consistency Panel", async () => {
    const learner = await learnerResting("2026-12-22");
    const monday = noonOf("2026-12-21");
    expect(await app.purchaseRestDay(learner, monday)).toMatchObject({
      status: "purchased",
    });
    expect(
      await app.scheduleRestDay(learner, monday, { day: "2026-12-29" }),
    ).toEqual({ status: "scheduled", day: "2026-12-29" });

    const { days, restDaysInStock } = await app.readConsistency(
      learner,
      noonOf("2026-12-23"),
    );

    expect(days).toEqual([
      expect.objectContaining({ date: "2026-12-20", isStudyDay: true }),
      expect.objectContaining({ date: "2026-12-21", isStudyDay: true }),
      {
        date: "2026-12-22",
        studyMinutes: 0,
        isStudyDay: false,
        isRestDay: true,
      },
      {
        date: "2026-12-29",
        studyMinutes: 0,
        isStudyDay: false,
        isRestDay: true,
      },
    ]);
    expect(restDaysInStock).toBe(2);
  });

  it("keeps a used Rest Day on the panel and in the Streak", async () => {
    const learner = await learnerResting("2026-12-22");
    const wednesday = noonOf("2026-12-23");
    await study(learner, "2026-12-23", wednesday);
    const thursday = noonOf("2026-12-24");
    await study(learner, "2026-12-24", thursday);

    const consistency = await app.readConsistency(learner, thursday);

    expect(consistency.currentStreak).toBe(4);
    expect(consistency.restDaysInStock).toBe(0);
    expect(consistency.days).toContainEqual(
      expect.objectContaining({ date: "2026-12-22", isRestDay: true }),
    );
  });

  it("turns a Rest Day into a Study Day when the Learner studies on it", async () => {
    const learner = await learnerResting("2026-12-22");
    const tuesday = noonOf("2026-12-22");

    await study(learner, "2026-12-22", tuesday, 30);

    const consistency = await app.readConsistency(learner, tuesday);
    expect(consistency.days.at(-1)).toEqual({
      date: "2026-12-22",
      studyMinutes: 30,
      isStudyDay: true,
      isRestDay: false,
    });
    expect(consistency.currentStreak).toBe(3);
    expect(consistency.restDaysInStock).toBe(1);
  });

  it("turns a Rest Day into a Study Day when a completion is logged for it the next day", async () => {
    const learner = await learnerResting("2026-12-22");
    const wednesday = noonOf("2026-12-23");

    await study(learner, "2026-12-22", wednesday);

    const consistency = await app.readConsistency(learner, wednesday);
    expect(consistency.days.at(-1)).toMatchObject({
      date: "2026-12-22",
      isStudyDay: true,
      isRestDay: false,
    });
    expect(consistency.currentStreak).toBe(3);
  });

  it("stops protecting the Streak once the Rest Day is cancelled", async () => {
    const learner = await learnerResting("2026-12-22");
    const monday = noonOf("2026-12-21");
    const [restDay] = (await app.readStore(learner, monday)).purchases;
    await app.cancelPurchase(learner, monday, {
      purchaseId: restDay?.id ?? "",
    });

    const consistency = await app.readConsistency(
      learner,
      noonOf("2026-12-23"),
    );

    expect(consistency.currentStreak).toBe(0);
    expect(consistency.days.map((day) => day.date)).toEqual([
      "2026-12-20",
      "2026-12-21",
    ]);
  });

  it("does not let another Learner's Rest Day protect a Streak", async () => {
    await learnerResting("2026-12-22");
    const learner = await registerLearner(connection.db);
    await study(learner, "2026-12-21", noonOf("2026-12-21"));

    const consistency = await app.readConsistency(
      learner,
      noonOf("2026-12-23"),
    );

    expect(consistency.currentStreak).toBe(0);
    expect(consistency.days).toHaveLength(1);
  });
});
