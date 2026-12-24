import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { lesson } from "@/server/db/schema";
import { fictionalCourseMapContent } from "../../../tests/helpers/course-maps";
import { registerLearner } from "../../../tests/helpers/learners";
import { createApplication } from "./application";
import type { Learner } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);
const now = new Date("2026-12-23T15:00:00Z");
const today = "2026-12-23";

afterAll(() => connection.close());

// The fictional Course has two sections, so its default Journey has two
// Phases: "Fundamentos" with "Olhando para o céu" (Boas-vindas, 245 s;
// Constelações principais, 1,290 s; Como ler uma carta celeste, text) and
// "Ferramentas do observador" (Binóculos ou telescópio?, video without a
// duration; Aplicativos recomendados, link), then "Prática" with "Primeira
// noite de observação" (Checklist da noite, 610 s; a quiz).

/** Imports the fictional Course, starts its Journey, returns Lesson ids by title. */
async function studyFictionalCourse(
  learner: Learner,
): Promise<{ courseId: string; ids: Record<string, string> }> {
  const imported = await app.importCourseMap(learner, now, {
    content: fictionalCourseMapContent(),
  });
  if (imported.status !== "imported") throw new Error(imported.status);
  const { courseId } = imported;
  const journey = await app.createDefaultJourney(learner, now, { courseId });
  if (journey.status !== "created") throw new Error(journey.status);

  const outline = await app.readCourse(learner, now, { courseId });
  const ids: Record<string, string> = {};
  for (const section of outline?.sections ?? []) {
    for (const module of section.modules) {
      const detail = await app.readCourseModule(learner, now, {
        courseId,
        moduleId: module.id,
      });
      for (const group of detail?.lessonGroups ?? []) {
        for (const item of group.lessons) ids[item.title] = item.id;
      }
    }
  }
  return { courseId, ids };
}

async function complete(
  learner: Learner,
  ids: Record<string, string>,
  titles: string[],
  studyDay = today,
): Promise<void> {
  for (const title of titles) {
    const result = await app.completeLesson(learner, now, {
      lessonId: ids[title] ?? "",
      studyDay,
    });
    if (result.status !== "completed") throw new Error(result.status);
  }
}

const FIRST_PHASE = [
  "Boas-vindas",
  "Constelações principais",
  "Como ler uma carta celeste",
  "Binóculos ou telescópio?",
  "Aplicativos recomendados",
];

describe("readActiveJourney progress", () => {
  it("counts completed Lessons and their video time per Module", async () => {
    const learner = await registerLearner(connection.db);
    const { ids } = await studyFictionalCourse(learner);

    await complete(learner, ids, ["Boas-vindas"]);
    await complete(
      learner,
      ids,
      ["Checklist da noite", "Como ler uma carta celeste"],
      "2026-12-22",
    );
    const active = await app.readActiveJourney(learner, now);

    expect(
      active?.phases.flatMap((phase) =>
        phase.modules.map((module) => ({
          title: module.title,
          completed: module.completedLessonCount,
          of: module.lessonCount,
          completedSeconds: module.completedVideoDurationSeconds,
        })),
      ),
    ).toEqual([
      {
        title: "Olhando para o céu",
        completed: 2,
        of: 3,
        completedSeconds: 245,
      },
      {
        title: "Ferramentas do observador",
        completed: 0,
        of: 2,
        completedSeconds: 0,
      },
      {
        title: "Primeira noite de observação",
        completed: 1,
        of: 2,
        completedSeconds: 610,
      },
    ]);
  });

  it("shows each Lesson's XP and the day it was completed", async () => {
    const learner = await registerLearner(connection.db);
    const { ids } = await studyFictionalCourse(learner);

    await complete(learner, ids, ["Boas-vindas"], "2026-12-22");
    const active = await app.readActiveJourney(learner, now);

    expect(
      active?.phases[0]?.modules.flatMap((module) =>
        (module.lessons ?? []).map((item) => ({
          title: item.title,
          xp: item.xp,
          completedOn: item.completedOn,
        })),
      ),
    ).toEqual([
      { title: "Boas-vindas", xp: 4, completedOn: "2026-12-22" },
      { title: "Constelações principais", xp: 22, completedOn: null },
      { title: "Como ler uma carta celeste", xp: 10, completedOn: null },
      { title: "Binóculos ou telescópio?", xp: 10, completedOn: null },
      { title: "Aplicativos recomendados", xp: 10, completedOn: null },
    ]);
  });

  it("makes the first Phase with an incomplete Lesson the current one, and loads only its Lessons", async () => {
    const learner = await registerLearner(connection.db);
    const { ids } = await studyFictionalCourse(learner);

    await complete(learner, ids, FIRST_PHASE);
    const active = await app.readActiveJourney(learner, now);

    expect(
      active?.phases.map((phase) => ({
        title: phase.title,
        current: phase.current,
        completed: phase.completed,
        lessons: phase.modules.map((module) => module.lessons?.length ?? null),
      })),
    ).toEqual([
      {
        title: "Fundamentos",
        current: false,
        completed: true,
        lessons: [null, null],
      },
      { title: "Prática", current: true, completed: false, lessons: [2] },
    ]);
  });

  it("has no current Phase once every Lesson is completed", async () => {
    const learner = await registerLearner(connection.db);
    const { ids } = await studyFictionalCourse(learner);

    await complete(learner, ids, Object.keys(ids));
    const active = await app.readActiveJourney(learner, now);

    expect(
      active?.phases.map((phase) => [phase.current, phase.completed]),
    ).toEqual([
      [false, true],
      [false, true],
    ]);
  });

  it("keeps a completed Lesson's XP when its duration changes later", async () => {
    const learner = await registerLearner(connection.db);
    const { ids } = await studyFictionalCourse(learner);
    await complete(learner, ids, ["Constelações principais"]);

    // A re-import may bring new durations.
    for (const title of ["Constelações principais", "Boas-vindas"]) {
      await connection.db
        .update(lesson)
        .set({ durationSeconds: 3_600 })
        .where(eq(lesson.id, ids[title] ?? ""));
    }
    const active = await app.readActiveJourney(learner, now);
    const again = await app.completeLesson(learner, now, {
      lessonId: ids["Constelações principais"] ?? "",
      studyDay: today,
    });

    const lessons = active?.phases[0]?.modules[0]?.lessons ?? [];
    expect(lessons.map((item) => [item.title, item.xp])).toEqual([
      ["Boas-vindas", 60],
      ["Constelações principais", 22],
      ["Como ler uma carta celeste", 10],
    ]);
    expect(again).toEqual({
      status: "already_completed",
      completion: { studyDay: today, xp: 22, studyTimeSeconds: 1_290 },
    });
    expect((await app.readXp(learner, now)).totalXp).toBe(22);
  });

  it("counts a Lesson once across two Journeys that hold it, even when both complete it at once", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await studyFictionalCourse(learner);
    const second = await app.createDefaultJourney(learner, now, { courseId });
    expect(second).toMatchObject({ status: "created", active: false });

    const results = await Promise.all(
      [today, "2026-12-22"].map((studyDay) =>
        app.completeLesson(learner, now, {
          lessonId: ids["Checklist da noite"] ?? "",
          studyDay,
        }),
      ),
    );
    const active = await app.readActiveJourney(learner, now);

    expect(results.map((result) => result.status).sort()).toEqual([
      "already_completed",
      "completed",
    ]);
    expect((await app.readXp(learner, now)).totalXp).toBe(10);
    expect(active?.phases[1]?.modules[0]?.completedLessonCount).toBe(1);
  });

  it("shows a Learner none of another Learner's completions", async () => {
    const ana = await registerLearner(connection.db);
    const bruno = await registerLearner(connection.db);
    const anaCourse = await studyFictionalCourse(ana);
    await studyFictionalCourse(bruno);

    await complete(ana, anaCourse.ids, FIRST_PHASE);
    const brunoJourney = await app.readActiveJourney(bruno, now);

    expect(
      brunoJourney?.phases.map((phase) => [phase.current, phase.completed]),
    ).toEqual([
      [true, false],
      [false, false],
    ]);
    expect(
      brunoJourney?.phases.flatMap((phase) =>
        phase.modules.map((module) => module.completedLessonCount),
      ),
    ).toEqual([0, 0, 0]);
    expect((await app.readXp(bruno, now)).totalXp).toBe(0);
  });
});
