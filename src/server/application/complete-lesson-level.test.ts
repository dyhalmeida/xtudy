import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { registerLearner } from "../../../tests/helpers/learners";
import { completeVideos } from "../../../tests/helpers/study";
import { createApplication } from "./application";
import type { Learner } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);

/** 12:00 on 23 Dec 2026 in São Paulo. */
const now = new Date("2026-12-23T15:00:00Z");
const today = "2026-12-23";

afterAll(() => connection.close());

/** Imports a Course of videos and returns each Lesson's id, in order. */
async function importVideos(
  learner: Learner,
  minutes: number[],
): Promise<string[]> {
  const sourceId = `course-${crypto.randomUUID()}`;
  const base = `https://cursos.exemplo.test/${sourceId}`;
  const content = JSON.stringify({
    schemaVersion: 1,
    completeness: "complete",
    course: { sourceId, title: "Curso de teste", url: base },
    modules: [
      {
        sourceId: `${sourceId}-module`,
        title: "Módulo único",
        lessons: minutes.map((value, index) => ({
          sourceId: `${sourceId}-lesson-${index}`,
          title: `Vídeo ${index + 1}`,
          type: "video",
          durationSeconds: value * 60,
          url: `${base}/aulas/${index}`,
        })),
      },
    ],
  });
  const imported = await app.importCourseMap(learner, now, { content });
  if (imported.status !== "imported") throw new Error(imported.status);
  const outline = await app.readCourse(learner, now, {
    courseId: imported.courseId,
  });
  const moduleId = outline?.sections[0]?.modules[0]?.id ?? "";
  const module = await app.readCourseModule(learner, now, {
    courseId: imported.courseId,
    moduleId,
  });
  return (module?.lessonGroups ?? []).flatMap((group) =>
    group.lessons.map((lesson) => lesson.id),
  );
}

/** A Learner with `xp` Total XP, who has one Lesson of `nextMinutes` pending. */
async function learnerWithXp(xp: number, nextMinutes: number) {
  const learner = await registerLearner(connection.db);
  if (xp > 0) {
    // A video lasts 24 hours at most, so large totals come in several videos.
    const minutes: number[] = [];
    for (let left = xp; left > 0; left -= 1400)
      minutes.push(Math.min(left, 1400));
    await completeVideos(app, learner, now, { minutes, studyDay: today });
  }
  const [lessonId] = await importVideos(learner, [nextMinutes]);
  return { learner, lessonId: lessonId ?? "" };
}

async function complete(learner: Learner, lessonId: string) {
  return app.completeLesson(learner, now, { lessonId, studyDay: today });
}

describe("completeLesson and Career Levels", () => {
  it.each([
    // [XP before, XP of the Lesson, level reached]
    [0, 1, null], // 1 XP: still Estagiário
    [1198, 1, null], // 1199: just below Júnior I
    [1199, 1, "Júnior I"], // exactly 1200
    [1190, 11, "Júnior I"], // above the threshold
    [10799, 1, "Pleno II"], // middle level boundary
    [10798, 1, null],
    [27599, 1, "Principal"], // last level boundary
  ])(
    "with %i XP, a %i XP Lesson reaches %s",
    async (before, minutes, level) => {
      const { learner, lessonId } = await learnerWithXp(before, minutes);

      const result = await complete(learner, lessonId);

      if (result.status !== "completed") throw new Error(result.status);
      expect(result.levelReached?.name ?? null).toBe(level);
    },
  );

  it("names the level only once the Lesson that crosses the threshold is completed", async () => {
    const learner = await registerLearner(connection.db);
    const [first, second, third] = await importVideos(learner, [600, 600, 1]);

    const results = [
      await complete(learner, first ?? ""),
      await complete(learner, second ?? ""),
      await complete(learner, third ?? ""),
    ];

    expect(
      results.map((r) => (r.status === "completed" ? r.levelReached : "x")),
    ).toEqual([null, expect.objectContaining({ name: "Júnior I" }), null]);
  });

  it("never acknowledges a Lesson that was already completed", async () => {
    const { learner, lessonId } = await learnerWithXp(1199, 1);
    const first = await complete(learner, lessonId);
    expect(first.status === "completed" && first.levelReached?.name).toBe(
      "Júnior I",
    );

    const again = await complete(learner, lessonId);

    expect(again.status).toBe("already_completed");
    expect("levelReached" in again).toBe(false);
  });

  it("announces a level to exactly one of several concurrent completions", async () => {
    const learner = await registerLearner(connection.db);
    // 1199 XP, then two Lessons of 1 XP each: either one crosses 1200.
    const [big, ...small] = await importVideos(learner, [1199, 1, 1, 1, 1]);
    await complete(learner, big ?? "");

    const results = await Promise.all(
      small.map((lessonId) => complete(learner, lessonId)),
    );

    const announced = results.filter(
      (r) => r.status === "completed" && r.levelReached !== null,
    );
    expect(announced).toHaveLength(1);
  });
});
