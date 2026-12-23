import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import type { CourseMapLesson } from "@/lib/course-map/schema";
import { connectDatabase } from "@/server/db/client";
import { course, learner as learnerTable, lesson } from "@/server/db/schema";
import { registerLearner } from "../../../tests/helpers/learners";
import { createApplication } from "./application";
import type { Learner } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);

/** 12:00 on 23 Dec 2026 in São Paulo. */
const now = new Date("2026-12-23T15:00:00Z");
const today = "2026-12-23";

afterAll(() => connection.close());

type LessonSpec = Pick<CourseMapLesson, "title" | "type"> & {
  durationSeconds?: number;
};

/**
 * Imports a one-Module Course with the given Lessons, starts its Journey and
 * returns the id of each Lesson by title.
 */
async function studyCourse(
  learner: Learner,
  lessons: LessonSpec[],
  sourceId = `course-${crypto.randomUUID()}`,
): Promise<Record<string, string>> {
  const base = `https://cursos.exemplo.test/${sourceId}`;
  const content = JSON.stringify({
    schemaVersion: 1,
    completeness: "complete",
    course: { sourceId, title: "Curso de teste", url: base },
    modules: [
      {
        sourceId: `${sourceId}-module`,
        title: "Módulo único",
        lessons: lessons.map((item, index) => ({
          sourceId: `${sourceId}-lesson-${index}`,
          url: `${base}/aulas/${index}`,
          ...item,
        })),
      },
    ],
  });
  const imported = await app.importCourseMap(learner, now, { content });
  if (imported.status !== "imported") throw new Error(imported.status);
  const journey = await app.createDefaultJourney(learner, now, {
    courseId: imported.courseId,
  });
  if (journey.status !== "created") throw new Error(journey.status);

  const active = await app.readActiveJourney(learner, now);
  const ids: Record<string, string> = {};
  for (const phase of active?.phases ?? []) {
    for (const module of phase.modules) {
      for (const lesson of module.lessons ?? []) ids[lesson.title] = lesson.id;
    }
  }
  return ids;
}

async function totalXpOf(learner: Learner): Promise<number> {
  return (await app.readXp(learner, now)).totalXp;
}

describe("completeLesson", () => {
  it("awards a video 1 XP per minute of its duration, rounded", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [
      { title: "Vinte minutos", type: "video", durationSeconds: 1_200 },
      { title: "Meio minuto a mais", type: "video", durationSeconds: 150 },
      { title: "Quase três", type: "video", durationSeconds: 149 },
    ]);

    const results = await Promise.all(
      ["Vinte minutos", "Meio minuto a mais", "Quase três"].map((title) =>
        app.completeLesson(learner, now, {
          lessonId: ids[title] ?? "",
          studyDay: today,
        }),
      ),
    );

    expect(results).toEqual([
      {
        status: "completed",
        completion: { studyDay: today, xp: 20, studyTimeSeconds: 1_200 },
        levelReached: null,
      },
      {
        status: "completed",
        completion: { studyDay: today, xp: 3, studyTimeSeconds: 150 },
        levelReached: null,
      },
      {
        status: "completed",
        completion: { studyDay: today, xp: 2, studyTimeSeconds: 149 },
        levelReached: null,
      },
    ]);
    expect(await totalXpOf(learner)).toBe(25);
  });

  it("awards at least 1 XP to a video shorter than half a minute", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [
      { title: "Vinheta", type: "video", durationSeconds: 20 },
    ]);

    const result = await app.completeLesson(learner, now, {
      lessonId: ids.Vinheta ?? "",
      studyDay: today,
    });

    expect(result).toEqual({
      status: "completed",
      completion: { studyDay: today, xp: 1, studyTimeSeconds: 20 },
      levelReached: null,
    });
  });

  it("awards 10 XP and no Study Time to texts, links, quizzes and videos without a duration", async () => {
    const learner = await registerLearner(connection.db);
    const titles = ["Texto", "Link", "Quiz", "Vídeo sem duração"];
    const ids = await studyCourse(learner, [
      { title: "Texto", type: "text" },
      { title: "Link", type: "link" },
      { title: "Quiz", type: "quiz" },
      { title: "Vídeo sem duração", type: "video" },
    ]);

    const results = await Promise.all(
      titles.map((title) =>
        app.completeLesson(learner, now, {
          lessonId: ids[title] ?? "",
          studyDay: today,
        }),
      ),
    );

    for (const result of results) {
      expect(result).toEqual({
        status: "completed",
        completion: { studyDay: today, xp: 10, studyTimeSeconds: 0 },
        levelReached: null,
      });
    }
    expect(await totalXpOf(learner)).toBe(40);
  });

  it("ignores a duration declared for a Lesson that is not a video", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [{ title: "Texto", type: "text" }]);
    // The Course Map refuses this, so it can only come from stored data.
    await connection.db
      .update(lesson)
      .set({ durationSeconds: 3_600 })
      .where(eq(lesson.id, ids.Texto ?? ""));

    const result = await app.completeLesson(learner, now, {
      lessonId: ids.Texto ?? "",
      studyDay: today,
    });

    expect(result).toMatchObject({
      completion: { xp: 10, studyTimeSeconds: 0 },
    });
  });

  it("dates a completion yesterday when the Learner asks", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [{ title: "Quiz", type: "quiz" }]);

    const result = await app.completeLesson(learner, now, {
      lessonId: ids.Quiz ?? "",
      studyDay: "2026-12-22",
    });

    expect(result).toMatchObject({
      status: "completed",
      completion: { studyDay: "2026-12-22" },
    });
  });

  it("refuses any day other than today or yesterday", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [{ title: "Quiz", type: "quiz" }]);

    for (const studyDay of [
      "2026-12-21",
      "2026-12-24",
      "2025-12-23",
      "ontem",
      "",
    ]) {
      expect(
        await app.completeLesson(learner, now, {
          lessonId: ids.Quiz ?? "",
          studyDay,
        }),
      ).toEqual({
        status: "day_not_allowed",
        allowed: ["2026-12-23", "2026-12-22"],
      });
    }
    expect(await totalXpOf(learner)).toBe(0);
  });

  it("turns the day at midnight in São Paulo, even when UTC is already on the next day", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [
      { title: "A", type: "quiz" },
      { title: "B", type: "quiz" },
      { title: "C", type: "quiz" },
      { title: "D", type: "quiz" },
    ]);
    // 23:59:59 on 23 Dec in São Paulo, already 24 Dec in UTC.
    const lateNight = new Date("2026-12-24T02:59:59Z");
    // Midnight on 24 Dec in São Paulo.
    const midnight = new Date("2026-12-24T03:00:00Z");

    const before = await Promise.all([
      app.completeLesson(learner, lateNight, {
        lessonId: ids.A ?? "",
        studyDay: "2026-12-24",
      }),
      app.completeLesson(learner, lateNight, {
        lessonId: ids.A ?? "",
        studyDay: "2026-12-22",
      }),
    ]);
    const after = await Promise.all([
      app.completeLesson(learner, midnight, {
        lessonId: ids.B ?? "",
        studyDay: "2026-12-22",
      }),
      app.completeLesson(learner, midnight, {
        lessonId: ids.C ?? "",
        studyDay: "2026-12-24",
      }),
      app.completeLesson(learner, midnight, {
        lessonId: ids.D ?? "",
        studyDay: "2026-12-23",
      }),
    ]);

    expect(before.map((result) => result.status)).toEqual([
      "day_not_allowed",
      "completed",
    ]);
    expect(after.map((result) => result.status)).toEqual([
      "day_not_allowed",
      "completed",
      "completed",
    ]);
  });

  it("awards XP once when the same Lesson is completed again", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [
      { title: "Aula", type: "video", durationSeconds: 600 },
    ]);
    const lessonId = ids.Aula ?? "";

    await app.completeLesson(learner, now, {
      lessonId,
      studyDay: "2026-12-22",
    });
    const again = await app.completeLesson(learner, now, {
      lessonId,
      studyDay: today,
    });

    expect(again).toEqual({
      status: "already_completed",
      completion: { studyDay: "2026-12-22", xp: 10, studyTimeSeconds: 600 },
    });
    expect(await totalXpOf(learner)).toBe(10);
  });

  it("awards XP once when the same Lesson is completed many times at once", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [
      { title: "Aula", type: "video", durationSeconds: 1_800 },
    ]);
    const lessonId = ids.Aula ?? "";

    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        app.completeLesson(learner, now, {
          lessonId,
          studyDay: index % 2 === 0 ? today : "2026-12-22",
        }),
      ),
    );

    expect(
      results.filter((result) => result.status === "completed"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "already_completed"),
    ).toHaveLength(7);
    expect(await totalXpOf(learner)).toBe(30);
  });

  it("refuses a Lesson that is not in the Learner's Catalog", async () => {
    const learner = await registerLearner(connection.db);

    for (const lessonId of ["not-an-id", crypto.randomUUID()]) {
      expect(
        await app.completeLesson(learner, now, { lessonId, studyDay: today }),
      ).toEqual({ status: "lesson_not_found" });
    }
  });

  it("does not let one Learner complete another Learner's Lesson or see their XP", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const ids = await studyCourse(owner, [{ title: "Quiz", type: "quiz" }]);
    await app.completeLesson(owner, now, {
      lessonId: ids.Quiz ?? "",
      studyDay: today,
    });

    const attempt = await app.completeLesson(intruder, now, {
      lessonId: ids.Quiz ?? "",
      studyDay: today,
    });

    expect(attempt).toEqual({ status: "lesson_not_found" });
    expect(await app.readXp(intruder, now)).toEqual({
      totalXp: 0,
      xpBalance: 0,
    });
    expect(await app.readXp(owner, now)).toEqual({
      totalXp: 10,
      xpBalance: 10,
    });
  });
});

describe("readXp", () => {
  it("starts at zero and keeps the XP Balance equal to Total XP while nothing is spent", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [
      { title: "Aula", type: "video", durationSeconds: 2_700 },
      { title: "Quiz", type: "quiz" },
    ]);
    const before = await app.readXp(learner, now);

    for (const title of ["Aula", "Quiz"]) {
      await app.completeLesson(learner, now, {
        lessonId: ids[title] ?? "",
        studyDay: today,
      });
    }

    expect(before).toEqual({ totalXp: 0, xpBalance: 0 });
    expect(await app.readXp(learner, now)).toEqual({
      totalXp: 55,
      xpBalance: 55,
    });
  });
});

describe("Lesson Completion database rules", () => {
  it("refuses to delete a completed Lesson, or the Course that holds it", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [{ title: "Quiz", type: "quiz" }]);
    await app.completeLesson(learner, now, {
      lessonId: ids.Quiz ?? "",
      studyDay: today,
    });
    const [owned] = await connection.db
      .select({ courseId: lesson.courseId })
      .from(lesson)
      .where(eq(lesson.id, ids.Quiz ?? ""));

    await expect(
      connection.db.delete(lesson).where(eq(lesson.id, ids.Quiz ?? "")),
    ).rejects.toThrow();
    await expect(
      connection.db.delete(course).where(eq(course.id, owned?.courseId ?? "")),
    ).rejects.toThrow();
    expect(await totalXpOf(learner)).toBe(10);
  });

  it("still deletes a Course without completions", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [{ title: "Quiz", type: "quiz" }]);
    const [owned] = await connection.db
      .select({ courseId: lesson.courseId })
      .from(lesson)
      .where(eq(lesson.id, ids.Quiz ?? ""));

    await connection.db
      .delete(course)
      .where(eq(course.id, owned?.courseId ?? ""));

    expect(await app.readCatalog(learner, now)).toEqual([]);
  });

  it("removes the completions along with a deleted Learner", async () => {
    const learner = await registerLearner(connection.db);
    const ids = await studyCourse(learner, [{ title: "Quiz", type: "quiz" }]);
    await app.completeLesson(learner, now, {
      lessonId: ids.Quiz ?? "",
      studyDay: today,
    });

    await connection.db
      .delete(learnerTable)
      .where(eq(learnerTable.id, learner.id));

    expect(await totalXpOf(learner)).toBe(0);
  });
});
