import { afterAll, describe, expect, inject, it } from "vitest";
import type { CourseMap } from "@/lib/course-map/schema";
import { connectDatabase } from "@/server/db/client";
import { lessonCompletion } from "@/server/db/schema";
import {
  fictionalCourseMap,
  generateCourseMap,
} from "../../../tests/helpers/course-maps";
import { registerLearner } from "../../../tests/helpers/learners";
import { createApplication } from "./application";
import type { Learner } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);
const now = new Date("2026-12-23T15:00:00Z");
const today = "2026-12-23";

afterAll(() => connection.close());

type Imported = { courseId: string; moduleIds: string[]; lessonIds: string[] };

async function importMap(
  learner: Learner,
  map: CourseMap = fictionalCourseMap(),
): Promise<Imported> {
  const imported = await app.importCourseMap(learner, now, {
    content: JSON.stringify(map),
  });
  if (imported.status !== "imported") throw new Error(imported.status);
  return {
    courseId: imported.courseId,
    ...(await idsOf(learner, imported.courseId)),
  };
}

async function idsOf(learner: Learner, courseId: string) {
  const outline = await app.readCourse(learner, now, { courseId });
  const moduleIds: string[] = [];
  const lessonIds: string[] = [];
  for (const section of outline?.sections ?? []) {
    for (const module of section.modules) {
      moduleIds.push(module.id);
      const detail = await app.readCourseModule(learner, now, {
        courseId,
        moduleId: module.id,
      });
      for (const group of detail?.lessonGroups ?? []) {
        for (const item of group.lessons) lessonIds.push(item.id);
      }
    }
  }
  return { moduleIds, lessonIds };
}

async function complete(learner: Learner, lessonId: string) {
  const result = await app.completeLesson(learner, now, {
    lessonId,
    studyDay: today,
  });
  if (result.status !== "completed") throw new Error(result.status);
}

function otherCourse(sourceId: string): CourseMap {
  return generateCourseMap({
    sourceId,
    sections: 1,
    modulesPerSection: 2,
    lessonsPerModule: 2,
  });
}

describe("deleteCourse", () => {
  it("deletes a Course without completions and takes its Modules out of every Journey", async () => {
    const learner = await registerLearner(connection.db);
    const doomed = await importMap(learner);
    const kept = await importMap(learner, otherCourse("kept-course"));
    const first = await app.createDefaultJourney(learner, now, {
      courseId: doomed.courseId,
    });
    if (first.status !== "created") throw new Error(first.status);
    const second = await app.createJourney(learner, now, { title: "Mista" });
    if (second.status !== "created") throw new Error(second.status);
    const phase = await app.createPhase(learner, now, {
      journeyId: second.journeyId,
      title: "Tudo",
    });
    if (phase.status !== "created") throw new Error(phase.status);
    for (const moduleId of [doomed.moduleIds[0], kept.moduleIds[0]]) {
      await app.addModule(learner, now, {
        journeyId: second.journeyId,
        phaseId: phase.phaseId,
        moduleId: String(moduleId),
      });
    }

    const result = await app.deleteCourse(learner, now, {
      courseId: doomed.courseId,
    });

    expect(result).toEqual({ status: "deleted" });
    expect(
      await app.readCourse(learner, now, { courseId: doomed.courseId }),
    ).toBe(null);
    expect(
      (await app.readCatalog(learner, now)).map((item) => item.id),
    ).toEqual([kept.courseId]);
    const journeys = await app.listJourneys(learner, now);
    expect(journeys).toHaveLength(2);
    expect(journeys.filter((item) => item.active)).toHaveLength(1);
    // The Journeys and their Phases remain; only the Modules are gone.
    const mixed = await app.readJourney(learner, now, {
      journeyId: second.journeyId,
    });
    expect(
      mixed?.phases.flatMap((item) => item.modules.map((m) => m.id)),
    ).toEqual([kept.moduleIds[0]]);
    const emptied = await app.readJourney(learner, now, {
      journeyId: first.journeyId,
    });
    expect(emptied?.active).toBe(true);
    expect(emptied?.phases.every((item) => item.modules.length === 0)).toBe(
      true,
    );
    expect(await app.readActiveJourney(learner, now)).not.toBeNull();
  });

  it("refuses a Course with a completion and keeps everything", async () => {
    const learner = await registerLearner(connection.db);
    const studied = await importMap(learner);
    await app.createDefaultJourney(learner, now, {
      courseId: studied.courseId,
    });
    await complete(learner, String(studied.lessonIds[0]));
    const xp = await app.readXp(learner, now);

    const result = await app.deleteCourse(learner, now, {
      courseId: studied.courseId,
    });

    expect(result).toEqual({ status: "has_completions", completedLessons: 1 });
    const outline = await app.readCourse(learner, now, {
      courseId: studied.courseId,
    });
    expect(outline?.completedLessons).toBe(1);
    expect(await app.readXp(learner, now)).toEqual(xp);
    expect(
      (
        await app.readJourney(learner, now, {
          journeyId: (await app.listJourneys(learner, now))[0]?.id ?? "",
        })
      )?.phases.length,
    ).toBeGreaterThan(0);
  });

  it("refuses a delete when a completion is committed after it starts", async () => {
    const learner = await registerLearner(connection.db);
    const studied = await importMap(learner);
    const lessonId = String(studied.lessonIds[0]);
    const xp = await app.readXp(learner, now);

    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let inserted: () => void = () => {};
    const insertedFlag = new Promise<void>((resolve) => {
      inserted = resolve;
    });
    // A completion in flight: inserted but not yet committed.
    const completion = connection.db.transaction(async (tx) => {
      await tx.insert(lessonCompletion).values({
        learnerId: learner.id,
        lessonId,
        studyDay: today,
        xp: 5,
        studyTimeSeconds: 60,
        completedAt: now,
      });
      inserted();
      await held;
    });
    await insertedFlag;

    let settled = false;
    const deleting = app
      .deleteCourse(learner, now, { courseId: studied.courseId })
      .finally(() => {
        settled = true;
      });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(settled).toBe(false);
    release();
    await completion;

    expect(await deleting).toEqual({
      status: "has_completions",
      completedLessons: 1,
    });
    expect(
      await app.readCourse(learner, now, { courseId: studied.courseId }),
    ).not.toBeNull();
    expect((await app.readXp(learner, now)).totalXp).toBe(xp.totalXp + 5);
  });

  it("never loses a completion nor leaves a half-deleted Course when both race", async () => {
    const learner = await registerLearner(connection.db);
    const outcomes: string[] = [];
    for (let round = 0; round < 8; round += 1) {
      const studied = await importMap(learner, otherCourse(`race-${round}`));
      const lessonId = String(studied.lessonIds[0]);

      const [deleted, completed] = await Promise.all([
        app.deleteCourse(learner, now, { courseId: studied.courseId }),
        app.completeLesson(learner, now, { lessonId, studyDay: today }),
      ]);

      const outline = await app.readCourse(learner, now, {
        courseId: studied.courseId,
      });
      outcomes.push(
        [
          deleted.status,
          completed.status,
          outline === null ? "gone" : `kept:${outline.completedLessons}`,
        ].join(" / "),
      );
    }
    // Either the delete won, or the completion did: never a mix.
    for (const outcome of outcomes) {
      expect([
        "deleted / lesson_not_found / gone",
        "has_completions / completed / kept:1",
      ]).toContain(outcome);
    }
  });

  it("does not touch another Learner's Course", async () => {
    const owner = await registerLearner(connection.db);
    const stranger = await registerLearner(connection.db);
    const { courseId } = await importMap(owner);

    expect(await app.deleteCourse(stranger, now, { courseId })).toEqual({
      status: "course_not_found",
    });
    expect(await app.archiveCourse(stranger, now, { courseId })).toEqual({
      status: "course_not_found",
    });
    expect(await app.deleteCourse(owner, now, { courseId: "nope" })).toEqual({
      status: "course_not_found",
    });
    expect(await app.readCatalog(owner, now)).toHaveLength(1);
  });
});

describe("archiveCourse and restoreCourse", () => {
  it("hides an archived Course from the Catalog list and finds it in the archived ones", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId } = await importMap(learner);

    expect(await app.archiveCourse(learner, now, { courseId })).toEqual({
      status: "archived",
    });
    expect(await app.archiveCourse(learner, now, { courseId })).toEqual({
      status: "already_archived",
    });

    expect(await app.readCatalog(learner, now)).toEqual([]);
    const archived = await app.readArchivedCourses(learner, now);
    expect(archived.map((item) => item.id)).toEqual([courseId]);
    expect(archived[0]?.archivedAt).toEqual(now);
    // The Course is still readable, so it can be restored from its page.
    expect((await app.readCourse(learner, now, { courseId }))?.archived).toBe(
      true,
    );

    expect(await app.restoreCourse(learner, now, { courseId })).toEqual({
      status: "restored",
    });
    expect(await app.restoreCourse(learner, now, { courseId })).toEqual({
      status: "not_archived",
    });
    expect(
      (await app.readCatalog(learner, now)).map((item) => item.id),
    ).toEqual([courseId]);
    expect(await app.readArchivedCourses(learner, now)).toEqual([]);
  });

  it("keeps completions, XP and the Modules already in Journeys", async () => {
    const learner = await registerLearner(connection.db);
    const studied = await importMap(learner);
    await app.createDefaultJourney(learner, now, {
      courseId: studied.courseId,
    });
    await complete(learner, String(studied.lessonIds[0]));
    const xp = await app.readXp(learner, now);
    const journeyBefore = await app.readActiveJourney(learner, now);

    await app.archiveCourse(learner, now, { courseId: studied.courseId });

    expect(await app.readXp(learner, now)).toEqual(xp);
    expect(await app.readActiveJourney(learner, now)).toEqual(journeyBefore);
    expect(
      (await app.readCourse(learner, now, { courseId: studied.courseId }))
        ?.completedLessons,
    ).toBe(1);
    // A completed Course cannot be deleted, archived or not.
    expect(
      await app.deleteCourse(learner, now, { courseId: studied.courseId }),
    ).toEqual({ status: "has_completions", completedLessons: 1 });

    await app.restoreCourse(learner, now, { courseId: studied.courseId });
    expect(await app.readXp(learner, now)).toEqual(xp);
  });

  it("does not offer Modules of an archived Course for new additions, but keeps those in a Journey", async () => {
    const learner = await registerLearner(connection.db);
    const archived = await importMap(learner);
    const other = await importMap(learner, otherCourse("other-course"));
    const journey = await app.createDefaultJourney(learner, now, {
      courseId: archived.courseId,
    });
    if (journey.status !== "created") throw new Error(journey.status);
    const phase = await app.createPhase(learner, now, {
      journeyId: journey.journeyId,
      title: "Nova",
    });
    if (phase.status !== "created") throw new Error(phase.status);
    await app.archiveCourse(learner, now, { courseId: archived.courseId });
    await app.archiveCourse(learner, now, { courseId: other.courseId });
    const unheld = String(other.moduleIds[0]);

    expect(
      await app.addModule(learner, now, {
        journeyId: journey.journeyId,
        phaseId: phase.phaseId,
        moduleId: unheld,
      }),
    ).toEqual({ status: "module_not_found" });
    expect(
      await app.addModulesToActiveJourney(learner, now, {
        courseId: other.courseId,
        moduleIds: [unheld],
      }),
    ).toEqual({ status: "nothing_to_add" });
    expect(
      await app.createDefaultJourney(learner, now, {
        courseId: other.courseId,
      }),
    ).toEqual({ status: "course_not_found" });

    const detail = await app.readJourney(learner, now, {
      journeyId: journey.journeyId,
    });
    expect(detail?.phases.flatMap((item) => item.modules)).toHaveLength(
      archived.moduleIds.length,
    );

    await app.restoreCourse(learner, now, { courseId: other.courseId });
    expect(
      await app.addModule(learner, now, {
        journeyId: journey.journeyId,
        phaseId: phase.phaseId,
        moduleId: unheld,
      }),
    ).toEqual({ status: "added" });
  });

  it("keeps a re-imported archived Course archived and offers no new Modules", async () => {
    const learner = await registerLearner(connection.db);
    const map = fictionalCourseMap();
    const { courseId } = await importMap(learner, map);
    await app.createDefaultJourney(learner, now, { courseId });
    await app.archiveCourse(learner, now, { courseId });
    const longer: CourseMap = {
      ...map,
      course: { ...map.course, title: "Título novo" },
      sections: map.sections?.map((section, index, all) =>
        index === all.length - 1
          ? { ...section, moduleIds: [...section.moduleIds, "modulo-novo"] }
          : section,
      ),
      modules: [
        ...map.modules,
        {
          sourceId: "modulo-novo",
          title: "Módulo novo",
          lessons: [
            {
              sourceId: "aula-nova",
              title: "Aula nova",
              type: "text",
              url: `${map.course.url}/aula-nova`,
            },
          ],
        },
      ],
    };
    const content = JSON.stringify(longer);

    const preview = await app.previewCourseMap(learner, now, { content });
    expect(preview).toMatchObject({
      status: "update_ready",
      update: { courseId, archived: true },
    });
    const updated = await app.importCourseMap(learner, now, {
      content,
      previewed: "update",
      fingerprint:
        preview.status === "update_ready" ? preview.update.fingerprint : "",
    });

    expect(updated).toMatchObject({
      status: "updated",
      courseId,
      archived: true,
      newModules: [],
    });
    expect(await app.readCatalog(learner, now)).toEqual([]);
    const [still] = await app.readArchivedCourses(learner, now);
    expect(still).toMatchObject({ id: courseId, title: "Título novo" });
    expect(still?.modules).toBe(map.modules.length + 1);

    await app.restoreCourse(learner, now, { courseId });
    expect((await app.readCatalog(learner, now))[0]?.modules).toBe(
      map.modules.length + 1,
    );
  });

  it("deletes an archived Course without completions", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId } = await importMap(learner);
    await app.archiveCourse(learner, now, { courseId });

    expect(await app.deleteCourse(learner, now, { courseId })).toEqual({
      status: "deleted",
    });
    expect(await app.readArchivedCourses(learner, now)).toEqual([]);
  });

  it("keeps each Learner's archive to themselves", async () => {
    const dora = await registerLearner(connection.db);
    const enzo = await registerLearner(connection.db);
    const { courseId } = await importMap(dora);
    await importMap(enzo);

    await app.archiveCourse(dora, now, { courseId });

    expect(await app.readArchivedCourses(enzo, now)).toEqual([]);
    expect(await app.readCatalog(enzo, now)).toHaveLength(1);
    expect(await app.restoreCourse(enzo, now, { courseId })).toEqual({
      status: "course_not_found",
    });
    expect(await app.readArchivedCourses(dora, now)).toHaveLength(1);
  });
});
