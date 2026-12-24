import { afterAll, describe, expect, inject, it } from "vitest";
import type { CourseMap } from "@/lib/course-map/schema";
import { connectDatabase, type Database } from "@/server/db/client";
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

// The fictional Course: "Fundamentos" holds "Olhando para o céu" (Boas-vindas,
// Constelações principais, Como ler uma carta celeste) and "Ferramentas do
// observador" (Binóculos ou telescópio?, Aplicativos recomendados); "Prática"
// holds "Primeira noite de observação" (Checklist da noite, Quiz final).

type Studied = { courseId: string; ids: Record<string, string> };

/** Imports a map and returns the Course id and its Lesson ids by title. */
async function importMap(
  learner: Learner,
  map: CourseMap = fictionalCourseMap(),
): Promise<Studied> {
  const imported = await app.importCourseMap(learner, now, {
    content: JSON.stringify(map),
  });
  if (imported.status !== "imported") throw new Error(imported.status);
  return {
    courseId: imported.courseId,
    ids: await lessonIds(learner, imported.courseId),
  };
}

async function lessonIds(
  learner: Learner,
  courseId: string,
): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  for (const module of await modulesOf(learner, courseId)) {
    for (const item of module.lessons) ids[item.title] = item.id;
  }
  return ids;
}

/** Every Module of a Course in order, with its Lessons in order. */
async function modulesOf(learner: Learner, courseId: string) {
  const outline = await app.readCourse(learner, now, { courseId });
  const modules = [];
  for (const section of outline?.sections ?? []) {
    for (const module of section.modules) {
      const detail = await app.readCourseModule(learner, now, {
        courseId,
        moduleId: module.id,
      });
      modules.push({
        id: module.id,
        section: section.title,
        title: module.title,
        archived: module.archived,
        lessons: (detail?.lessonGroups ?? []).flatMap((group) =>
          group.lessons.map((item) => ({
            id: item.id,
            title: item.title,
            archived: item.archived,
            durationSeconds: item.durationSeconds,
            group: group.label,
          })),
        ),
      });
    }
  }
  return modules;
}

/** The Course as titles: section › Module › Lessons, archived ones marked. */
async function outlineOf(learner: Learner, courseId: string) {
  return (await modulesOf(learner, courseId)).map((module) => ({
    module: `${module.section ?? "-"} › ${module.title}${module.archived ? " (arquivado)" : ""}`,
    lessons: module.lessons.map(
      (item) => `${item.title}${item.archived ? " (arquivada)" : ""}`,
    ),
  }));
}

async function complete(
  learner: Learner,
  ids: Record<string, string>,
  titles: string[],
): Promise<void> {
  for (const title of titles) {
    const result = await app.completeLesson(learner, now, {
      lessonId: ids[title] ?? "",
      studyDay: today,
    });
    if (result.status !== "completed") throw new Error(result.status);
  }
}

async function reimport(learner: Learner, map: CourseMap) {
  const result = await app.importCourseMap(learner, now, {
    content: JSON.stringify(map),
  });
  if (result.status !== "updated") throw new Error(result.status);
  return result;
}

async function previewUpdate(learner: Learner, map: CourseMap) {
  const result = await app.previewCourseMap(learner, now, {
    content: JSON.stringify(map),
  });
  if (result.status !== "update_ready") throw new Error(result.status);
  return result.update;
}

function moduleOf(map: CourseMap, sourceId: string) {
  const found = map.modules.find((item) => item.sourceId === sourceId);
  if (!found) throw new Error(`No Module ${sourceId}`);
  return found;
}

function withoutLesson(map: CourseMap, sourceId: string): CourseMap {
  for (const item of map.modules) {
    item.lessons = item.lessons.filter((entry) => entry.sourceId !== sourceId);
  }
  return map;
}

/** The changes as `kind: title` lines, the easiest way to read them. */
function linesOf(
  items: { kind: string; title: string; fields: string[] }[],
): string[] {
  return items.map(
    (item) =>
      `${item.kind}: ${item.title}${item.fields.length > 0 ? ` [${item.fields.join(", ")}]` : ""}`,
  );
}

describe("re-importing a Course already in the Catalog", () => {
  it("previews what will be added, changed, archived and removed, and saves nothing", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Boas-vindas"]);
    const before = await outlineOf(learner, courseId);

    const map = fictionalCourseMap();
    map.course.title = "Astronomia de Bolso, 2ª edição";
    withoutLesson(map, "les-welcome");
    withoutLesson(map, "les-apps");
    const sky = moduleOf(map, "mod-sky");
    const constellations = sky.lessons[0];
    if (constellations?.type === "video") {
      constellations.title = "As constelações";
      constellations.durationSeconds = 1300;
    }
    sky.lessons.push({
      sourceId: "les-planets",
      title: "Planetas visíveis",
      type: "video",
      url: "https://cursos.exemplo.test/astronomia/aulas/les-planets",
      durationSeconds: 420,
    });
    const preview = await app.previewCourseMap(learner, now, {
      content: JSON.stringify(map),
    });

    expect(preview.status).toBe("update_ready");
    if (preview.status !== "update_ready") return;
    expect(preview.update.courseId).toBe(courseId);
    expect(preview.update.title).toBe("Curso Fictício de Astronomia de Bolso");
    const { changes } = preview.update;
    expect(changes.hasChanges).toBe(true);
    expect(changes.course).toEqual({
      title: "Astronomia de Bolso, 2ª edição",
      previousTitle: "Curso Fictício de Astronomia de Bolso",
      fields: ["title"],
    });
    expect(linesOf(changes.lessons)).toEqual([
      "archived: Boas-vindas",
      "changed: As constelações [title, duration]",
      "added: Planetas visíveis",
      "removed: Aplicativos recomendados",
    ]);
    expect(changes.lessons[1]?.previousTitle).toBe("Constelações principais");
    expect(changes.lessons.at(-1)?.moduleTitle).toBe(
      "Ferramentas do observador",
    );
    expect(changes.modules).toEqual([]);
    expect(changes.sections).toEqual([]);

    expect(await outlineOf(learner, courseId)).toEqual(before);
  });

  it("applies the changes when confirmed and validates the map again", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId } = await importMap(learner);
    const invalid = fictionalCourseMap();
    moduleOf(invalid, "mod-sky").lessons = [];

    const refused = await app.importCourseMap(learner, now, {
      content: JSON.stringify(invalid),
    });
    const map = fictionalCourseMap();
    moduleOf(map, "mod-night").title = "Noite de observação";
    const updated = await reimport(learner, map);

    expect(refused.status).toBe("invalid");
    expect(updated.courseId).toBe(courseId);
    expect(linesOf(updated.changes.modules)).toEqual([
      "changed: Noite de observação [title]",
    ]);
    expect(await app.readCatalog(learner, now)).toHaveLength(1);
    expect((await outlineOf(learner, courseId))[2]?.module).toBe(
      "Prática › Noite de observação",
    );
  });

  it("matches Lessons by source identifier, so a renamed or moved Lesson keeps its completion", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Constelações principais"]);
    const xpBefore = await app.readXp(learner, now);

    const map = fictionalCourseMap();
    const [moved] = moduleOf(map, "mod-sky").lessons.splice(1, 1);
    if (!moved) throw new Error("No Lesson to move");
    moved.title = "Constelações do hemisfério sul";
    moduleOf(map, "mod-night").lessons.unshift(moved);
    const { changes } = await reimport(learner, map);

    expect(linesOf(changes.lessons)).toEqual([
      "changed: Constelações do hemisfério sul [title, module]",
    ]);
    const night = (await modulesOf(learner, courseId))[2];
    expect(night?.lessons[0]).toMatchObject({
      id: ids["Constelações principais"],
      title: "Constelações do hemisfério sul",
      archived: false,
    });
    const again = await app.completeLesson(learner, now, {
      lessonId: ids["Constelações principais"] ?? "",
      studyDay: today,
    });
    expect(again.status).toBe("already_completed");
    expect(await app.readXp(learner, now)).toEqual(xpBefore);
  });

  it("with a complete map, archives missing Lessons that were completed and removes the others", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Constelações principais"]);
    const xpBefore = await app.readXp(learner, now);

    const map = fictionalCourseMap();
    withoutLesson(map, "les-constellations");
    withoutLesson(map, "les-star-chart");
    await reimport(learner, map);

    expect((await outlineOf(learner, courseId))[0]).toEqual({
      module: "Fundamentos › Olhando para o céu",
      lessons: ["Boas-vindas", "Constelações principais (arquivada)"],
    });
    expect(await app.readXp(learner, now)).toEqual(xpBefore);
    const again = await app.completeLesson(learner, now, {
      lessonId: ids["Constelações principais"] ?? "",
      studyDay: today,
    });
    expect(again.status).toBe("already_completed");
  });

  it("keeps a Module that left the source while it holds Archived Lessons, and removes one without completions", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Checklist da noite"]);

    const map = fictionalCourseMap();
    map.modules = map.modules.filter(
      (item) => item.sourceId !== "mod-night" && item.sourceId !== "mod-tools",
    );
    map.sections = [
      { sourceId: "path-basics", title: "Fundamentos", moduleIds: ["mod-sky"] },
    ];
    const { changes } = await reimport(learner, map);

    expect(linesOf(changes.sections)).toEqual(["archived: Prática"]);
    expect(linesOf(changes.modules)).toEqual([
      "archived: Primeira noite de observação",
      "removed: Ferramentas do observador",
    ]);
    expect(linesOf(changes.lessons)).toEqual([
      "archived: Checklist da noite",
      "removed: Binóculos ou telescópio?",
      "removed: Aplicativos recomendados",
      "removed: Quiz final",
    ]);
    expect(await outlineOf(learner, courseId)).toEqual([
      {
        module: "Fundamentos › Olhando para o céu",
        lessons: [
          "Boas-vindas",
          "Constelações principais",
          "Como ler uma carta celeste",
        ],
      },
      {
        module: "Prática › Primeira noite de observação (arquivado)",
        lessons: ["Checklist da noite (arquivada)"],
      },
    ]);
  });

  it("with a partial map, leaves the Modules it does not list untouched and replaces the ones it lists whole", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Aplicativos recomendados"]);

    const full = fictionalCourseMap();
    const tools = moduleOf(full, "mod-tools");
    tools.lessons = tools.lessons.filter(
      (entry) => entry.sourceId === "les-binoculars",
    );
    tools.lessons.push({
      sourceId: "les-red-light",
      title: "Lanterna vermelha",
      type: "text",
      url: "https://cursos.exemplo.test/astronomia/aulas/les-red-light",
    });
    const partial: CourseMap = {
      ...full,
      completeness: "partial",
      sections: [
        {
          sourceId: "path-basics",
          title: "Fundamentos",
          moduleIds: ["mod-tools"],
        },
      ],
      modules: [tools],
    };
    const { changes } = await reimport(learner, partial);

    expect(linesOf(changes.lessons)).toEqual([
      "archived: Aplicativos recomendados",
      "added: Lanterna vermelha",
    ]);
    expect(changes.modules).toEqual([]);
    expect(changes.course.fields).toEqual([]);
    expect(await outlineOf(learner, courseId)).toEqual([
      {
        module: "Fundamentos › Olhando para o céu",
        lessons: [
          "Boas-vindas",
          "Constelações principais",
          "Como ler uma carta celeste",
        ],
      },
      {
        module: "Fundamentos › Ferramentas do observador",
        lessons: [
          "Binóculos ou telescópio?",
          "Aplicativos recomendados (arquivada)",
          "Lanterna vermelha",
        ],
      },
      {
        module: "Prática › Primeira noite de observação",
        lessons: ["Checklist da noite", "Quiz final"],
      },
    ]);
  });

  it("changes nothing when the same map is imported twice", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Quiz final"]);
    const map = fictionalCourseMap();
    withoutLesson(map, "les-quiz");
    withoutLesson(map, "les-apps");
    moduleOf(map, "mod-sky").lessons.reverse();
    await reimport(learner, map);
    const after = await outlineOf(learner, courseId);

    const preview = await previewUpdate(learner, map);
    const writes: string[] = [];
    const counting = createApplication(countingWrites(connection.db, writes));
    const second = await counting.importCourseMap(learner, now, {
      content: JSON.stringify(map),
    });

    expect(preview.changes).toMatchObject({
      hasChanges: false,
      course: { fields: [] },
      sections: [],
      modules: [],
      lessons: [],
    });
    expect(second).toMatchObject({
      status: "updated",
      changes: { hasChanges: false },
      newModules: [],
    });
    expect(writes).toEqual([]);
    expect(await outlineOf(learner, courseId)).toEqual(after);
  });

  it("restores an Archived Lesson that comes back to the source, with its completion", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Checklist da noite"]);
    const xpBefore = await app.readXp(learner, now);
    const gone = fictionalCourseMap();
    gone.modules = gone.modules.filter((item) => item.sourceId !== "mod-night");
    gone.sections = gone.sections?.slice(0, 1);
    await reimport(learner, gone);

    const { changes } = await reimport(learner, fictionalCourseMap());

    expect(linesOf(changes.sections)).toEqual(["restored: Prática"]);
    expect(linesOf(changes.modules)).toEqual([
      "restored: Primeira noite de observação",
    ]);
    expect(linesOf(changes.lessons)).toEqual([
      "restored: Checklist da noite",
      "added: Quiz final",
    ]);
    expect((await outlineOf(learner, courseId))[2]).toEqual({
      module: "Prática › Primeira noite de observação",
      lessons: ["Checklist da noite", "Quiz final"],
    });
    const again = await app.completeLesson(learner, now, {
      lessonId: ids["Checklist da noite"] ?? "",
      studyDay: today,
    });
    expect(again.status).toBe("already_completed");
    expect(await app.readXp(learner, now)).toEqual(xpBefore);
  });

  it("updates a changed duration but never the XP of a past completion", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await app.createDefaultJourney(learner, now, { courseId });
    await complete(learner, ids, ["Boas-vindas"]);
    const xpBefore = await app.readXp(learner, now);

    const map = fictionalCourseMap();
    const welcome = moduleOf(map, "mod-sky").lessons[0];
    if (welcome?.type === "video") welcome.durationSeconds = 3600;
    await reimport(learner, map);

    expect(await app.readXp(learner, now)).toEqual(xpBefore);
    expect(xpBefore.totalXp).toBe(4);
    const journey = await app.readActiveJourney(learner, now);
    const lessons = journey?.phases[0]?.modules[0]?.lessons ?? [];
    expect(lessons[0]).toMatchObject({
      title: "Boas-vindas",
      durationSeconds: 3600,
      xp: 4,
    });
  });

  it("keeps Journeys' Phases and order, removes Modules that left, and only offers the new ones", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId } = await importMap(learner);
    await app.createDefaultJourney(learner, now, { courseId });

    const map = fictionalCourseMap();
    map.modules = map.modules.filter((item) => item.sourceId !== "mod-tools");
    map.modules.splice(1, 0, {
      sourceId: "mod-moon",
      title: "A Lua",
      lessons: [
        {
          sourceId: "les-moon",
          title: "Fases da Lua",
          type: "video",
          url: "https://cursos.exemplo.test/astronomia/aulas/les-moon",
          durationSeconds: 300,
        },
      ],
    });
    map.sections = [
      {
        sourceId: "path-practice",
        title: "Prática",
        moduleIds: ["mod-night"],
      },
      {
        sourceId: "path-basics",
        title: "Fundamentos",
        moduleIds: ["mod-sky", "mod-moon"],
      },
    ];
    const updated = await reimport(learner, map);

    const journey = await app.readActiveJourney(learner, now);
    expect(
      journey?.phases.map((phase) => ({
        title: phase.title,
        modules: phase.modules.map((module) => module.title),
      })),
    ).toEqual([
      { title: "Fundamentos", modules: ["Olhando para o céu"] },
      { title: "Prática", modules: ["Primeira noite de observação"] },
    ]);
    expect(updated.newModules).toEqual([
      { id: expect.any(String), title: "A Lua" },
    ]);
    expect(updated.changes.course.fields).toEqual(["order"]);

    const added = await app.addModulesToActiveJourney(learner, now, {
      courseId,
      moduleIds: updated.newModules.map((module) => module.id),
    });
    expect(added.status).toBe("added");
    const offered = await app.readActiveJourney(learner, now);
    expect(
      offered?.phases.map((phase) => ({
        title: phase.title,
        modules: phase.modules.map((module) => module.title),
      })),
    ).toEqual([
      { title: "Fundamentos", modules: ["Olhando para o céu"] },
      { title: "Prática", modules: ["Primeira noite de observação"] },
      {
        title: "Novidades de Curso Fictício de Astronomia de Bolso",
        modules: ["A Lua"],
      },
    ]);
  });

  it("shows Archived Lessons in the Journey, completed and marked, and keeps them in Total XP", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await app.createDefaultJourney(learner, now, { courseId });
    await complete(learner, ids, ["Boas-vindas"]);

    await reimport(learner, withoutLesson(fictionalCourseMap(), "les-welcome"));

    const journey = await app.readActiveJourney(learner, now);
    const sky = journey?.phases[0]?.modules[0];
    expect(sky).toMatchObject({
      lessonCount: 3,
      completedLessonCount: 1,
      archived: false,
    });
    expect(sky?.lessons?.[0]).toMatchObject({
      title: "Boas-vindas",
      archived: true,
      completedOn: today,
      xp: 4,
    });
    expect(sky?.lessons?.[1]).toMatchObject({ archived: false });
    expect(await app.readXp(learner, now)).toEqual({
      totalXp: 4,
      xpBalance: 4,
    });
  });

  it("never touches another Learner's copy of the same Course", async () => {
    const learner = await registerLearner(connection.db);
    const other = await registerLearner(connection.db);
    await importMap(learner);
    const theirs = await importMap(other);
    await complete(other, theirs.ids, ["Boas-vindas"]);
    const theirOutline = await outlineOf(other, theirs.courseId);

    const map = fictionalCourseMap();
    map.modules = map.modules.slice(0, 1);
    map.sections = [
      { sourceId: "path-basics", title: "Fundamentos", moduleIds: ["mod-sky"] },
    ];
    withoutLesson(map, "les-welcome");
    const { changes } = await reimport(learner, map);

    expect(linesOf(changes.lessons)[0]).toBe("removed: Boas-vindas");
    expect(await outlineOf(other, theirs.courseId)).toEqual(theirOutline);
    expect(await app.readXp(other, now)).toEqual({ totalXp: 4, xpBalance: 4 });
    expect(await app.readXp(learner, now)).toEqual({
      totalXp: 0,
      xpBalance: 0,
    });
  });

  it("makes the Journey that received new Modules the most recently updated one", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId } = await importMap(learner);
    const [module] = await modulesOf(learner, courseId);
    const at = (minute: number) => new Date(now.getTime() + minute * 60_000);
    const a = await app.createJourney(learner, at(1), { title: "A" });
    await app.createJourney(learner, at(2), { title: "B" });
    const c = await app.createJourney(learner, at(3), { title: "C" });
    if (a.status !== "created" || c.status !== "created") throw new Error();

    const added = await app.addModulesToActiveJourney(learner, at(10), {
      courseId,
      moduleIds: [module?.id ?? ""],
    });
    await app.activateJourney(learner, at(11), { journeyId: c.journeyId });

    expect(added.status).toBe("added");
    expect(
      (await app.listJourneys(learner, at(12))).map((item) => item.title),
    ).toEqual(["C", "A", "B"]);
  });

  it("offers new Modules only to the Learner's own Active Journey", async () => {
    const learner = await registerLearner(connection.db);
    const other = await registerLearner(connection.db);
    const { courseId } = await importMap(learner);
    const theirs = await importMap(other);
    const [theirModule] = await modulesOf(other, theirs.courseId);
    const [ownModule] = await modulesOf(learner, courseId);
    const input = {
      courseId,
      moduleIds: [theirModule?.id ?? "", ownModule?.id ?? "", "not-an-id"],
    };

    const withoutJourney = await app.addModulesToActiveJourney(
      learner,
      now,
      input,
    );
    await app.createDefaultJourney(learner, now, { courseId });
    const alreadyHeld = await app.addModulesToActiveJourney(
      learner,
      now,
      input,
    );

    expect(withoutJourney).toEqual({ status: "no_active_journey" });
    expect(alreadyHeld).toEqual({ status: "nothing_to_add" });
    expect(
      (await app.readActiveJourney(learner, now))?.phases.map(
        (phase) => phase.title,
      ),
    ).toEqual(["Fundamentos", "Prática"]);
  });

  it("keeps a section that left the source while an archived Module holds it", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Quiz final"]);

    const map = fictionalCourseMap();
    map.sections = undefined;
    map.modules = map.modules.filter((item) => item.sourceId !== "mod-night");
    const { changes } = await reimport(learner, map);

    expect(linesOf(changes.sections)).toEqual([
      "archived: Prática",
      "removed: Fundamentos",
    ]);
    expect(await outlineOf(learner, courseId)).toEqual([
      {
        module: "- › Olhando para o céu",
        lessons: [
          "Boas-vindas",
          "Constelações principais",
          "Como ler uma carta celeste",
        ],
      },
      {
        module: "- › Ferramentas do observador",
        lessons: ["Binóculos ou telescópio?", "Aplicativos recomendados"],
      },
      {
        module: "Prática › Primeira noite de observação (arquivado)",
        lessons: ["Quiz final (arquivada)"],
      },
    ]);
  });

  it("lists an archived Module that stays in its section in Course order, ahead of Modules without one", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Boas-vindas"]);

    const map = fictionalCourseMap();
    map.sections = undefined;
    map.modules = map.modules.filter((item) => item.sourceId !== "mod-sky");
    await reimport(learner, map);

    expect(
      (await outlineOf(learner, courseId)).map((module) => module.module),
    ).toEqual([
      "Fundamentos › Olhando para o céu (arquivado)",
      "- › Ferramentas do observador",
      "- › Primeira noite de observação",
    ]);
  });

  it("refuses to confirm what the Learner did not preview", async () => {
    const learner = await registerLearner(connection.db);
    const content = JSON.stringify(fictionalCourseMap());

    const asUpdate = await app.importCourseMap(learner, now, {
      content,
      previewed: "update",
      fingerprint: "irrelevant",
    });
    await importMap(learner);
    const asNew = await app.importCourseMap(learner, now, {
      content,
      previewed: "new_course",
    });

    expect(asUpdate).toEqual({ status: "preview_outdated" });
    expect(asNew).toEqual({ status: "preview_outdated" });
    expect(await app.readCatalog(learner, now)).toHaveLength(1);
  });

  describe("confirming a previewed update", () => {
    async function previewOf(learner: Learner, map: CourseMap) {
      const preview = await app.previewCourseMap(learner, now, {
        content: JSON.stringify(map),
      });
      if (preview.status !== "update_ready") throw new Error(preview.status);
      return preview.update.fingerprint;
    }

    it("applies the plan the Learner previewed", async () => {
      const learner = await registerLearner(connection.db);
      await importMap(learner);
      const map = fictionalCourseMap();
      map.course.title = "Observação do céu";
      const fingerprint = await previewOf(learner, map);

      const result = await app.importCourseMap(learner, now, {
        content: JSON.stringify(map),
        previewed: "update",
        fingerprint,
      });

      expect(result.status).toBe("updated");
    });

    it("refuses an update without the fingerprint of its preview", async () => {
      const learner = await registerLearner(connection.db);
      await importMap(learner);
      const map = fictionalCourseMap();
      map.course.title = "Observação do céu";

      const result = await app.importCourseMap(learner, now, {
        content: JSON.stringify(map),
        previewed: "update",
      });

      expect(result).toEqual({ status: "preview_outdated" });
    });

    it("refuses when another import changed the Catalog after the preview", async () => {
      const learner = await registerLearner(connection.db);
      await importMap(learner);
      const map = fictionalCourseMap();
      map.course.title = "Observação do céu";
      const fingerprint = await previewOf(learner, map);
      // Another tab re-imports a map that changes the title meanwhile.
      const other = fictionalCourseMap();
      other.course.title = "Outro título";
      await reimport(learner, other);

      const result = await app.importCourseMap(learner, now, {
        content: JSON.stringify(map),
        previewed: "update",
        fingerprint,
      });

      expect(result).toEqual({ status: "preview_outdated" });
      const [course] = await app.readCatalog(learner, now);
      expect(course?.title).toBe("Outro título");
    });

    it("refuses when a completion turned a removal into an archive", async () => {
      const learner = await registerLearner(connection.db);
      const { ids } = await importMap(learner);
      const map = fictionalCourseMap();
      map.modules = map.modules.map((item) => ({
        ...item,
        lessons: item.lessons.filter((entry) => entry.title !== "Boas-vindas"),
      }));
      const fingerprint = await previewOf(learner, map);
      await complete(learner, ids, ["Boas-vindas"]);

      const result = await app.importCourseMap(learner, now, {
        content: JSON.stringify(map),
        previewed: "update",
        fingerprint,
      });

      expect(result).toEqual({ status: "preview_outdated" });
    });
  });

  it("re-imports the 1,440-Lesson map with a few changes in reasonable time", async () => {
    const learner = await registerLearner(connection.db);
    const original = generateCourseMap({ sourceId: "large-reimport" });
    const imported = await app.importCourseMap(learner, now, {
      content: JSON.stringify(original),
    });
    if (imported.status !== "imported") throw new Error(imported.status);
    const firstModule = await modulesOf(learner, imported.courseId).then(
      (modules) => modules[0],
    );
    await complete(
      learner,
      Object.fromEntries(
        (firstModule?.lessons ?? []).map((item) => [item.title, item.id]),
      ),
      ["Aula fictícia 1", "Aula fictícia 2"],
    );

    const map = generateCourseMap({ sourceId: "large-reimport" });
    const [first] = map.modules;
    if (!first) throw new Error("No Module");
    first.lessons.splice(0, 3);
    first.title = "Módulo fictício renomeado";
    map.modules.splice(60, 1);
    const sections = map.sections ?? [];
    for (const section of sections) {
      section.moduleIds = section.moduleIds.filter((id) =>
        map.modules.some((item) => item.sourceId === id),
      );
    }
    map.modules.push({
      sourceId: "large-reimport-extra",
      title: "Módulo extra",
      lessons: [
        {
          sourceId: "large-reimport-extra-1",
          title: "Aula extra",
          type: "text",
          url: "https://cursos.exemplo.test/large-reimport/aulas/extra",
        },
      ],
    });
    sections.at(-1)?.moduleIds.push("large-reimport-extra");
    const content = JSON.stringify(map);

    const previewStart = performance.now();
    const preview = await app.previewCourseMap(learner, now, { content });
    const previewMs = performance.now() - previewStart;
    const importStart = performance.now();
    const result = await app.importCourseMap(learner, now, { content });
    const importMs = performance.now() - importStart;

    console.info(
      `Large re-import (1,440 Lessons, ${Math.round(content.length / 1024)} KB): preview ${previewMs.toFixed(0)} ms, confirm ${importMs.toFixed(0)} ms`,
    );
    expect(preview.status).toBe("update_ready");
    expect(result.status).toBe("updated");
    if (result.status !== "updated") return;
    const kinds = result.changes.lessons.map((item) => item.kind);
    expect(kinds.filter((kind) => kind === "archived")).toHaveLength(2);
    expect(kinds.filter((kind) => kind === "removed")).toHaveLength(13);
    expect(kinds.filter((kind) => kind === "added")).toHaveLength(1);
    expect(importMs).toBeLessThan(5_000);
    expect(await app.readCatalog(learner, now)).toMatchObject([
      { modules: 120, lessons: 1440 - 3 - 12 + 2 + 1 },
    ]);
  });
});

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** A database that records every write its transactions make. */
function countingWrites(db: Database, writes: string[]): Database {
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property !== "transaction") {
        return Reflect.get(target, property, receiver);
      }
      return (run: (tx: Transaction) => Promise<unknown>) =>
        target.transaction((tx) =>
          run(
            new Proxy(tx, {
              get(inner, name, innerReceiver) {
                if (
                  name === "insert" ||
                  name === "update" ||
                  name === "delete"
                ) {
                  writes.push(String(name));
                }
                return Reflect.get(inner, name, innerReceiver);
              },
            }),
          ),
        );
    },
  });
}

describe("the default Journey of a Course with Modules outside its sections", () => {
  it("puts each sectionless Module in a Phase of its own, in Course order, and loses none", async () => {
    const learner = await registerLearner(connection.db);
    const { courseId, ids } = await importMap(learner);
    await complete(learner, ids, ["Checklist da noite"]);

    // A complete map without sections: "Primeira noite de observação" leaves
    // the source but keeps its Archived Lessons and its section, while the
    // two Modules that remain lose theirs.
    const flat = fictionalCourseMap();
    flat.modules = flat.modules.filter((item) => item.sourceId !== "mod-night");
    delete flat.sections;
    await reimport(learner, flat);
    expect(
      (await outlineOf(learner, courseId)).map((row) => row.module),
    ).toEqual([
      "- › Olhando para o céu",
      "- › Ferramentas do observador",
      "Prática › Primeira noite de observação (arquivado)",
    ]);

    await app.createDefaultJourney(learner, now, { courseId });

    const journey = await app.readActiveJourney(learner, now);
    expect(
      journey?.phases.map((item) => ({
        title: item.title,
        modules: item.modules.map((module) => module.title),
      })),
    ).toEqual([
      { title: "Olhando para o céu", modules: ["Olhando para o céu"] },
      {
        title: "Ferramentas do observador",
        modules: ["Ferramentas do observador"],
      },
      {
        title: "Prática",
        modules: ["Primeira noite de observação"],
      },
    ]);
  });
});
