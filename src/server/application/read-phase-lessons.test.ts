import { randomUUID } from "node:crypto";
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

// The fictional Course's default Journey has two Phases: "Fundamentos", with
// "Olhando para o céu" and "Ferramentas do observador", then "Prática", with
// "Primeira noite de observação" (Checklist da noite, 610 s; a quiz).

/** Imports the fictional Course and starts its Journey. */
async function studyFictionalCourse(learner: Learner): Promise<{
  courseId: string;
  phaseIds: string[];
  ids: Record<string, string>;
}> {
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
  const active = await app.readActiveJourney(learner, now);
  return {
    courseId,
    phaseIds: active?.phases.map((phase) => phase.id) ?? [],
    ids,
  };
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

describe("readPhaseLessons", () => {
  it("lists the Lessons of a Phase that is not the current one, Module by Module", async () => {
    const learner = await registerLearner(connection.db);
    const { phaseIds } = await studyFictionalCourse(learner);

    const modules = await app.readPhaseLessons(learner, now, {
      phaseId: phaseIds[1] ?? "",
    });

    expect(modules).toEqual([
      {
        id: expect.any(String),
        title: "Primeira noite de observação",
        courseId: expect.any(String),
        courseTitle: "Curso Fictício de Astronomia de Bolso",
        lessonCount: 2,
        videoDurationSeconds: 610,
        completedLessonCount: 0,
        completedVideoDurationSeconds: 0,
        archived: false,
        lessons: [
          expect.objectContaining({
            title: "Checklist da noite",
            type: "video",
            durationSeconds: 610,
            completedOn: null,
            archived: false,
          }),
          expect.objectContaining({
            type: "quiz",
            durationSeconds: null,
            completedOn: null,
            archived: false,
          }),
        ],
      },
    ]);
  });

  it("brings the Lessons with the same XP, links and Lesson Groups as the current Phase", async () => {
    const learner = await registerLearner(connection.db);
    const { phaseIds } = await studyFictionalCourse(learner);

    const fromRead = await app.readPhaseLessons(learner, now, {
      phaseId: phaseIds[0] ?? "",
    });
    const active = await app.readActiveJourney(learner, now);

    expect(fromRead).toEqual(active?.phases[0]?.modules);
  });

  it("shows the Lesson Completions of the Phase, whatever Journey they came from", async () => {
    const learner = await registerLearner(connection.db);
    const { phaseIds, ids } = await studyFictionalCourse(learner);

    await complete(learner, ids, ["Checklist da noite"], "2026-12-22");
    const [module] =
      (await app.readPhaseLessons(learner, now, {
        phaseId: phaseIds[1] ?? "",
      })) ?? [];

    expect(module).toMatchObject({
      completedLessonCount: 1,
      completedVideoDurationSeconds: 610,
    });
    expect(
      module?.lessons?.map((item) => [item.title, item.xp, item.completedOn]),
    ).toEqual([
      ["Checklist da noite", 10, "2026-12-22"],
      [expect.any(String), 10, null],
    ]);
  });

  it("reads a Phase whose Lessons are all completed", async () => {
    const learner = await registerLearner(connection.db);
    const { phaseIds, ids } = await studyFictionalCourse(learner);

    await complete(learner, ids, [
      "Boas-vindas",
      "Constelações principais",
      "Como ler uma carta celeste",
      "Binóculos ou telescópio?",
      "Aplicativos recomendados",
    ]);
    const active = await app.readActiveJourney(learner, now);
    const modules = await app.readPhaseLessons(learner, now, {
      phaseId: phaseIds[0] ?? "",
    });

    expect(active?.phases[0]).toMatchObject({
      completed: true,
      current: false,
    });
    expect(
      modules?.flatMap((module) =>
        (module.lessons ?? []).map((item) => item.completedOn),
      ),
    ).toEqual([today, today, today, today, today]);
  });

  it("keeps an Archived Lesson in its place, completed and marked", async () => {
    const learner = await registerLearner(connection.db);
    const { phaseIds, ids } = await studyFictionalCourse(learner);
    await complete(learner, ids, ["Checklist da noite"]);

    // A re-import archives a completed Lesson that left the platform.
    await connection.db
      .update(lesson)
      .set({ archivedAt: now })
      .where(eq(lesson.id, ids["Checklist da noite"] ?? ""));
    const [module] =
      (await app.readPhaseLessons(learner, now, {
        phaseId: phaseIds[1] ?? "",
      })) ?? [];

    expect(
      module?.lessons?.map((item) => [
        item.title,
        item.completedOn,
        item.archived,
      ]),
    ).toEqual([
      ["Checklist da noite", today, true],
      [expect.any(String), null, false],
    ]);
  });

  it("reads nothing from another Learner's Journey", async () => {
    const ana = await registerLearner(connection.db);
    const bruno = await registerLearner(connection.db);
    const anaCourse = await studyFictionalCourse(ana);
    await studyFictionalCourse(bruno);

    const read = await app.readPhaseLessons(bruno, now, {
      phaseId: anaCourse.phaseIds[1] ?? "",
    });

    expect(read).toBeNull();
  });

  it("reads only Phases of the Active Journey", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, phaseIds } = await studyFictionalCourse(learner);
    const second = await app.createDefaultJourney(learner, now, { courseId });
    if (second.status !== "created") throw new Error(second.status);
    await app.activateJourney(learner, now, { journeyId: second.journeyId });

    const read = await app.readPhaseLessons(learner, now, {
      phaseId: phaseIds[1] ?? "",
    });

    expect(read).toBeNull();
  });

  it("reads nothing for an unknown Phase or a malformed id", async () => {
    const learner = await registerLearner(connection.db);
    await studyFictionalCourse(learner);

    const unknown = await app.readPhaseLessons(learner, now, {
      phaseId: randomUUID(),
    });
    const malformed = await app.readPhaseLessons(learner, now, {
      phaseId: "fase-1",
    });

    expect(unknown).toBeNull();
    expect(malformed).toBeNull();
  });

  it("does not move the current Phase when a Lesson of a later Phase is completed", async () => {
    const learner = await registerLearner(connection.db);
    const { phaseIds, ids } = await studyFictionalCourse(learner);

    await complete(learner, ids, ["Checklist da noite"]);
    const active = await app.readActiveJourney(learner, now);
    const [module] =
      (await app.readPhaseLessons(learner, now, {
        phaseId: phaseIds[1] ?? "",
      })) ?? [];

    expect(active?.phases.map((phase) => phase.current)).toEqual([true, false]);
    expect(active?.phases[1]?.modules[0]?.completedLessonCount).toBe(1);
    expect(module?.lessons?.[0]?.completedOn).toBe(today);
    expect((await app.readXp(learner, now)).totalXp).toBe(10);
  });
});
