import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import {
  fictionalCourseMapContent,
  generateCourseMap,
} from "../../../tests/helpers/course-maps";
import { registerLearner } from "../../../tests/helpers/learners";
import { createApplication } from "./application";
import type { Learner } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);
const at = (minute: number) => new Date(Date.UTC(2026, 11, 23, 15, minute));

afterAll(() => connection.close());

function mapWithSourceId(sourceId: string): string {
  const map = JSON.parse(fictionalCourseMapContent());
  map.course.sourceId = sourceId;
  return JSON.stringify(map);
}

async function importCourse(
  learner: Learner,
  content = fictionalCourseMapContent(),
): Promise<string> {
  const result = await app.importCourseMap(learner, at(0), { content });
  if (result.status !== "imported") throw new Error(result.status);
  return result.courseId;
}

/** The fictional Course's default Journey: Fundamentos (2 Modules), Prática (1). */
async function defaultJourney(learner: Learner, courseId?: string) {
  const id = courseId ?? (await importCourse(learner));
  const result = await app.createDefaultJourney(learner, at(1), {
    courseId: id,
  });
  if (result.status !== "created") throw new Error(result.status);
  return result.journeyId;
}

async function emptyJourney(learner: Learner, title = "Vazia", minute = 1) {
  const result = await app.createJourney(learner, at(minute), { title });
  if (result.status !== "created") throw new Error(result.status);
  return result.journeyId;
}

async function outline(learner: Learner, journeyId: string) {
  const detail = await app.readJourney(learner, at(50), { journeyId });
  if (!detail) throw new Error("Journey not found");
  return detail.phases.map((phase) => ({
    title: phase.title,
    modules: phase.modules.map((module) => module.title),
  }));
}

async function phaseIds(learner: Learner, journeyId: string) {
  const detail = await app.readJourney(learner, at(50), { journeyId });
  return detail?.phases.map((phase) => phase.id) ?? [];
}

async function moduleIdsOf(learner: Learner, courseId: string) {
  const course = await app.readCourse(learner, at(50), { courseId });
  return Object.fromEntries(
    (course?.sections.flatMap((section) => section.modules) ?? []).map(
      (module) => [module.title, module.id],
    ),
  );
}

const OLHANDO = "Olhando para o céu";
const FERRAMENTAS = "Ferramentas do observador";
const PRIMEIRA_NOITE = "Primeira noite de observação";

describe("Phases", () => {
  it("creates Phases at the end, in order, with trimmed titles", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await emptyJourney(learner);

    for (const title of ["  Base ", "Prática"]) {
      expect(
        await app.createPhase(learner, at(2), { journeyId, title }),
      ).toMatchObject({ status: "created" });
    }

    expect(await outline(learner, journeyId)).toEqual([
      { title: "Base", modules: [] },
      { title: "Prática", modules: [] },
    ]);
  });

  it("refuses a bad Phase title and a Journey that is not the Learner's", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const journeyId = await emptyJourney(owner);

    expect(
      await app.createPhase(owner, at(2), { journeyId, title: "  " }),
    ).toEqual({ status: "invalid_title" });
    expect(
      await app.createPhase(intruder, at(2), { journeyId, title: "Minha" }),
    ).toEqual({ status: "not_found" });
    expect(
      await app.createPhase(owner, at(2), { journeyId: "x", title: "Minha" }),
    ).toEqual({ status: "not_found" });

    expect(await outline(owner, journeyId)).toEqual([]);
  });

  it("renames a Phase", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await defaultJourney(learner);
    const [first] = await phaseIds(learner, journeyId);

    expect(
      await app.renamePhase(learner, at(2), {
        journeyId,
        phaseId: first ?? "",
        title: " Bases ",
      }),
    ).toEqual({ status: "renamed" });
    expect(
      await app.renamePhase(learner, at(2), {
        journeyId,
        phaseId: first ?? "",
        title: "",
      }),
    ).toEqual({ status: "invalid_title" });

    expect((await outline(learner, journeyId)).map((p) => p.title)).toEqual([
      "Bases",
      "Prática",
    ]);
  });

  it("moves a Phase to another place, keeping the others in order", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await emptyJourney(learner);
    for (const title of ["A", "B", "C", "D"]) {
      await app.createPhase(learner, at(2), { journeyId, title });
    }
    const [a, b, c, d] = await phaseIds(learner, journeyId);

    await app.movePhase(learner, at(3), {
      journeyId,
      phaseId: d ?? "",
      toIndex: 0,
    });
    expect((await outline(learner, journeyId)).map((p) => p.title)).toEqual([
      "D",
      "A",
      "B",
      "C",
    ]);

    await app.movePhase(learner, at(4), {
      journeyId,
      phaseId: d ?? "",
      toIndex: 2,
    });
    expect((await outline(learner, journeyId)).map((p) => p.title)).toEqual([
      "A",
      "B",
      "D",
      "C",
    ]);

    // Beyond either end it stops at the end.
    await app.movePhase(learner, at(5), {
      journeyId,
      phaseId: a ?? "",
      toIndex: 99,
    });
    await app.movePhase(learner, at(5), {
      journeyId,
      phaseId: c ?? "",
      toIndex: -5,
    });
    expect((await outline(learner, journeyId)).map((p) => p.title)).toEqual([
      "C",
      "B",
      "D",
      "A",
    ]);
    expect(b).toBeDefined();
  });

  it("refuses a Phase position that is not a whole number", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await emptyJourney(learner);
    for (const title of ["A", "B", "C"]) {
      await app.createPhase(learner, at(2), { journeyId, title });
    }
    const [a] = await phaseIds(learner, journeyId);

    for (const toIndex of [Number.NaN, 1.5, Number.POSITIVE_INFINITY]) {
      const result = await app.movePhase(learner, at(3), {
        journeyId,
        phaseId: a ?? "",
        toIndex,
      });
      expect(result).toEqual({ status: "invalid_position" });
    }
    expect((await outline(learner, journeyId)).map((p) => p.title)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });

  it("moves a Phase with its Modules", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await defaultJourney(learner);
    const [first] = await phaseIds(learner, journeyId);

    await app.movePhase(learner, at(2), {
      journeyId,
      phaseId: first ?? "",
      toIndex: 1,
    });

    expect(await outline(learner, journeyId)).toEqual([
      { title: "Prática", modules: [PRIMEIRA_NOITE] },
      { title: "Fundamentos", modules: [OLHANDO, FERRAMENTAS] },
    ]);
  });

  it("deletes a Phase and its Modules from that Journey only", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const edited = await defaultJourney(learner, courseId);
    const untouched = await defaultJourney(learner, courseId);
    const [first] = await phaseIds(learner, edited);

    expect(
      await app.deletePhase(learner, at(2), {
        journeyId: edited,
        phaseId: first ?? "",
      }),
    ).toEqual({ status: "deleted" });

    expect(await outline(learner, edited)).toEqual([
      { title: "Prática", modules: [PRIMEIRA_NOITE] },
    ]);
    expect(await outline(learner, untouched)).toEqual([
      { title: "Fundamentos", modules: [OLHANDO, FERRAMENTAS] },
      { title: "Prática", modules: [PRIMEIRA_NOITE] },
    ]);
    const course = await app.readCourse(learner, at(3), { courseId });
    expect(course?.modules).toBe(3);
  });

  it("keeps Phases numbered after a deletion, so a new one lands last", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await defaultJourney(learner);
    const [first] = await phaseIds(learner, journeyId);

    await app.deletePhase(learner, at(2), { journeyId, phaseId: first ?? "" });
    await app.createPhase(learner, at(3), { journeyId, title: "Nova" });

    expect((await outline(learner, journeyId)).map((p) => p.title)).toEqual([
      "Prática",
      "Nova",
    ]);
  });

  it("does not touch the Phases of another Journey or Learner", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const courseId = await importCourse(owner);
    const mine = await defaultJourney(owner, courseId);
    const other = await defaultJourney(owner, courseId);
    const theirs = await emptyJourney(intruder);
    const [phaseOfMine] = await phaseIds(owner, mine);
    const phaseId = phaseOfMine ?? "";
    const before = await outline(owner, mine);

    const attempts = [
      // Another Learner, naming their own Journey and my Phase.
      await app.renamePhase(intruder, at(2), {
        journeyId: theirs,
        phaseId,
        title: "X",
      }),
      await app.movePhase(intruder, at(2), {
        journeyId: theirs,
        phaseId,
        toIndex: 1,
      }),
      await app.deletePhase(intruder, at(2), { journeyId: theirs, phaseId }),
      // Another Learner, naming my Journey.
      await app.deletePhase(intruder, at(2), { journeyId: mine, phaseId }),
      // The same Learner, but a Phase of a different Journey.
      await app.deletePhase(owner, at(2), { journeyId: other, phaseId }),
      await app.renamePhase(owner, at(2), {
        journeyId: other,
        phaseId,
        title: "X",
      }),
    ];

    expect(attempts).toEqual(attempts.map(() => ({ status: "not_found" })));
    expect(await outline(owner, mine)).toEqual(before);
    expect(await outline(owner, other)).toEqual(before);
  });
});

describe("Modules in a Journey", () => {
  it("adds whole Modules from different Courses to a Phase, at its end", async () => {
    const learner = await registerLearner(connection.db);
    const astronomy = await importCourse(learner);
    const other = await importCourse(learner, mapWithSourceId("outro-curso"));
    const journeyId = await emptyJourney(learner);
    await app.createPhase(learner, at(2), { journeyId, title: "Mistura" });
    const [phaseId] = await phaseIds(learner, journeyId);
    const fromAstronomy = await moduleIdsOf(learner, astronomy);
    const fromOther = await moduleIdsOf(learner, other);

    for (const moduleId of [
      fromAstronomy[FERRAMENTAS],
      fromOther[OLHANDO],
      fromAstronomy[OLHANDO],
    ]) {
      expect(
        await app.addModule(learner, at(3), {
          journeyId,
          phaseId: phaseId ?? "",
          moduleId: moduleId ?? "",
        }),
      ).toEqual({ status: "added" });
    }

    const detail = await app.readJourney(learner, at(4), { journeyId });
    expect(detail?.phases[0]?.modules.map((m) => m.courseId)).toEqual([
      astronomy,
      other,
      astronomy,
    ]);
    expect(detail?.phases[0]?.modules.map((m) => m.title)).toEqual([
      FERRAMENTAS,
      OLHANDO,
      OLHANDO,
    ]);
  });

  it("keeps a Module at most once per Journey but allows it in another", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const journeyId = await emptyJourney(learner);
    const second = await emptyJourney(learner, "Outra", 2);
    for (const id of [journeyId, second]) {
      await app.createPhase(learner, at(3), { journeyId: id, title: "A" });
      await app.createPhase(learner, at(3), { journeyId: id, title: "B" });
    }
    const [phaseA, phaseB] = await phaseIds(learner, journeyId);
    const [secondPhase] = await phaseIds(learner, second);
    const moduleId = (await moduleIdsOf(learner, courseId))[OLHANDO] ?? "";

    await app.addModule(learner, at(4), {
      journeyId,
      phaseId: phaseA ?? "",
      moduleId,
    });
    const again = await app.addModule(learner, at(4), {
      journeyId,
      phaseId: phaseB ?? "",
      moduleId,
    });
    const elsewhere = await app.addModule(learner, at(4), {
      journeyId: second,
      phaseId: secondPhase ?? "",
      moduleId,
    });

    expect(again).toEqual({ status: "already_in_journey" });
    expect(elsewhere).toEqual({ status: "added" });
    expect((await outline(learner, journeyId)).map((p) => p.modules)).toEqual([
      [OLHANDO],
      [],
    ]);
  });

  it("adds a Module once when it is asked for twice at the same time", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const journeyId = await emptyJourney(learner);
    await app.createPhase(learner, at(2), { journeyId, title: "A" });
    const [phaseId] = await phaseIds(learner, journeyId);
    const moduleId = (await moduleIdsOf(learner, courseId))[OLHANDO] ?? "";
    const input = { journeyId, phaseId: phaseId ?? "", moduleId };

    const results = await Promise.all([
      app.addModule(learner, at(3), input),
      app.addModule(learner, at(3), input),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([
      "added",
      "already_in_journey",
    ]);
  });

  it("refuses a Module that is not in a Course of the same Learner", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const courseId = await importCourse(owner);
    const journeyId = await emptyJourney(intruder);
    await app.createPhase(intruder, at(2), { journeyId, title: "A" });
    const [phaseId] = await phaseIds(intruder, journeyId);
    const foreignModule = (await moduleIdsOf(owner, courseId))[OLHANDO] ?? "";

    for (const moduleId of [foreignModule, "not-an-id", crypto.randomUUID()]) {
      expect(
        await app.addModule(intruder, at(3), {
          journeyId,
          phaseId: phaseId ?? "",
          moduleId,
        }),
      ).toEqual({ status: "module_not_found" });
    }

    expect(await outline(intruder, journeyId)).toEqual([
      { title: "A", modules: [] },
    ]);
  });

  it("refuses a Phase that is not in the Journey", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const journeyId = await emptyJourney(learner);
    const other = await defaultJourney(learner, courseId);
    const [foreignPhase] = await phaseIds(learner, other);
    const moduleId = (await moduleIdsOf(learner, courseId))[OLHANDO] ?? "";

    expect(
      await app.addModule(learner, at(3), {
        journeyId,
        phaseId: foreignPhase ?? "",
        moduleId,
      }),
    ).toEqual({ status: "not_found" });
  });

  it("refuses a Module position that is not a whole number", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await defaultJourney(learner);
    const [fundamentos] = await phaseIds(learner, journeyId);
    const modules = await moduleIdsOf(
      learner,
      (await app.readJourney(learner, at(2), { journeyId }))?.phases[0]
        ?.modules[0]?.courseId ?? "",
    );
    const before = await outline(learner, journeyId);

    for (const toIndex of [Number.NaN, 0.5, Number.NEGATIVE_INFINITY]) {
      const result = await app.moveModule(learner, at(3), {
        journeyId,
        moduleId: modules[FERRAMENTAS] ?? "",
        toPhaseId: fundamentos ?? "",
        toIndex,
      });
      expect(result).toEqual({ status: "invalid_position" });
    }
    expect(await outline(learner, journeyId)).toEqual(before);
  });

  it("moves a Module inside its Phase and between Phases", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await defaultJourney(learner);
    const [fundamentos, pratica] = await phaseIds(learner, journeyId);
    const modules = await moduleIdsOf(
      learner,
      (await app.readJourney(learner, at(2), { journeyId }))?.phases[0]
        ?.modules[0]?.courseId ?? "",
    );

    await app.moveModule(learner, at(2), {
      journeyId,
      moduleId: modules[FERRAMENTAS] ?? "",
      toPhaseId: fundamentos ?? "",
      toIndex: 0,
    });
    expect(await outline(learner, journeyId)).toEqual([
      { title: "Fundamentos", modules: [FERRAMENTAS, OLHANDO] },
      { title: "Prática", modules: [PRIMEIRA_NOITE] },
    ]);

    await app.moveModule(learner, at(3), {
      journeyId,
      moduleId: modules[OLHANDO] ?? "",
      toPhaseId: pratica ?? "",
      toIndex: 0,
    });
    expect(await outline(learner, journeyId)).toEqual([
      { title: "Fundamentos", modules: [FERRAMENTAS] },
      { title: "Prática", modules: [OLHANDO, PRIMEIRA_NOITE] },
    ]);

    await app.moveModule(learner, at(4), {
      journeyId,
      moduleId: modules[FERRAMENTAS] ?? "",
      toPhaseId: pratica ?? "",
      toIndex: 99,
    });
    expect(await outline(learner, journeyId)).toEqual([
      { title: "Fundamentos", modules: [] },
      { title: "Prática", modules: [OLHANDO, PRIMEIRA_NOITE, FERRAMENTAS] },
    ]);
  });

  it("refuses to move a Module that is not in the Journey, or into a foreign Phase", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const journeyId = await defaultJourney(learner, courseId);
    const other = await emptyJourney(learner, "Outra", 2);
    await app.createPhase(learner, at(3), { journeyId: other, title: "A" });
    const [foreignPhase] = await phaseIds(learner, other);
    const [first] = await phaseIds(learner, journeyId);
    const modules = await moduleIdsOf(learner, courseId);
    const before = await outline(learner, journeyId);

    expect(
      await app.moveModule(learner, at(4), {
        journeyId: other,
        moduleId: modules[OLHANDO] ?? "",
        toPhaseId: foreignPhase ?? "",
        toIndex: 0,
      }),
    ).toEqual({ status: "not_found" });
    expect(
      await app.moveModule(learner, at(4), {
        journeyId,
        moduleId: modules[OLHANDO] ?? "",
        toPhaseId: foreignPhase ?? "",
        toIndex: 0,
      }),
    ).toEqual({ status: "not_found" });

    expect(await outline(learner, journeyId)).toEqual(before);
    expect(first).toBeDefined();
  });

  it("removes a Module from the Journey and keeps the others numbered", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const journeyId = await defaultJourney(learner, courseId);
    const other = await defaultJourney(learner, courseId);
    const modules = await moduleIdsOf(learner, courseId);

    expect(
      await app.removeModule(learner, at(2), {
        journeyId,
        moduleId: modules[OLHANDO] ?? "",
      }),
    ).toEqual({ status: "removed" });
    expect(
      await app.removeModule(learner, at(2), {
        journeyId,
        moduleId: modules[OLHANDO] ?? "",
      }),
    ).toEqual({ status: "not_found" });
    const [fundamentos] = await phaseIds(learner, journeyId);
    await app.addModule(learner, at(3), {
      journeyId,
      phaseId: fundamentos ?? "",
      moduleId: modules[OLHANDO] ?? "",
    });

    expect(await outline(learner, journeyId)).toEqual([
      { title: "Fundamentos", modules: [FERRAMENTAS, OLHANDO] },
      { title: "Prática", modules: [PRIMEIRA_NOITE] },
    ]);
    expect((await outline(learner, other))[0]?.modules).toEqual([
      OLHANDO,
      FERRAMENTAS,
    ]);
  });

  it("does not let another Learner change the Modules of a Journey", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const courseId = await importCourse(owner);
    const journeyId = await defaultJourney(owner, courseId);
    const [first, second] = await phaseIds(owner, journeyId);
    const modules = await moduleIdsOf(owner, courseId);
    const before = await outline(owner, journeyId);

    const attempts = [
      await app.addModule(intruder, at(2), {
        journeyId,
        phaseId: first ?? "",
        moduleId: modules[OLHANDO] ?? "",
      }),
      await app.moveModule(intruder, at(2), {
        journeyId,
        moduleId: modules[OLHANDO] ?? "",
        toPhaseId: second ?? "",
        toIndex: 0,
      }),
      await app.removeModule(intruder, at(2), {
        journeyId,
        moduleId: modules[OLHANDO] ?? "",
      }),
    ];

    expect(attempts).toEqual(attempts.map(() => ({ status: "not_found" })));
    expect(await outline(owner, journeyId)).toEqual(before);
  });

  it("edits a Journey of a Course with 120 Modules", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(
      learner,
      JSON.stringify(generateCourseMap()),
    );
    const journeyId = await emptyJourney(learner);
    await app.createPhase(learner, at(2), { journeyId, title: "Tudo" });
    const [phaseId] = await phaseIds(learner, journeyId);
    const course = await app.readCourse(learner, at(2), { courseId });
    const modules = course?.sections.flatMap((section) => section.modules);

    for (const module of modules ?? []) {
      await app.addModule(learner, at(3), {
        journeyId,
        phaseId: phaseId ?? "",
        moduleId: module.id,
      });
    }
    const last = modules?.at(-1);
    await app.moveModule(learner, at(4), {
      journeyId,
      moduleId: last?.id ?? "",
      toPhaseId: phaseId ?? "",
      toIndex: 0,
    });

    const detail = await app.readJourney(learner, at(5), { journeyId });
    expect(detail?.phases[0]?.modules).toHaveLength(120);
    expect(detail?.phases[0]?.modules[0]?.title).toBe(last?.title);
    expect(detail?.phases[0]?.modules[1]?.title).toBe(modules?.[0]?.title);
  });
});

describe("Editing and the rest of the Learner's data", () => {
  async function catalogSnapshot(learner: Learner) {
    const courses = await app.readCatalog(learner, at(50));
    const outlines = await Promise.all(
      courses.map((item) =>
        app.readCourse(learner, at(50), { courseId: item.id }),
      ),
    );
    const modules = outlines.flatMap((item) =>
      (item?.sections.flatMap((section) => section.modules) ?? []).map(
        (module) => ({ courseId: item?.id ?? "", moduleId: module.id }),
      ),
    );
    const details = await Promise.all(
      modules.map((item) => app.readCourseModule(learner, at(50), item)),
    );
    return { courses, outlines, details };
  }

  it("leaves the Catalog exactly as it was after editing and deleting Journeys", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    await importCourse(learner, mapWithSourceId("segundo"));
    const before = await catalogSnapshot(learner);
    const journeyId = await defaultJourney(learner, courseId);
    const [first, second] = await phaseIds(learner, journeyId);
    const modules = await moduleIdsOf(learner, courseId);

    await app.renameJourney(learner, at(2), { journeyId, title: "Nova" });
    await app.createPhase(learner, at(2), { journeyId, title: "Extra" });
    await app.renamePhase(learner, at(2), {
      journeyId,
      phaseId: first ?? "",
      title: "Renomeada",
    });
    await app.moveModule(learner, at(2), {
      journeyId,
      moduleId: modules[OLHANDO] ?? "",
      toPhaseId: second ?? "",
      toIndex: 0,
    });
    await app.removeModule(learner, at(2), {
      journeyId,
      moduleId: modules[FERRAMENTAS] ?? "",
    });
    await app.deletePhase(learner, at(2), {
      journeyId,
      phaseId: second ?? "",
    });
    await app.deleteJourney(learner, at(3), { journeyId });

    expect(await catalogSnapshot(learner)).toEqual(before);
  });

  /** Lesson ids by title, across the Learner's whole Catalog. */
  async function lessonIdsOf(learner: Learner, courseId: string) {
    const ids: Record<string, string> = {};
    const modules = await moduleIdsOf(learner, courseId);
    for (const moduleId of Object.values(modules)) {
      const detail = await app.readCourseModule(learner, at(50), {
        courseId,
        moduleId,
      });
      for (const group of detail?.lessonGroups ?? []) {
        for (const item of group.lessons) ids[item.title] = item.id;
      }
    }
    return ids;
  }

  /**
   * What the Learner has earned: the XP and, for each completed Lesson, its
   * completion as the application reports it (a second attempt changes nothing
   * and returns the existing completion).
   */
  async function earnings(learner: Learner, ids: Record<string, string>) {
    const completions = await Promise.all(
      Object.entries(ids).map(async ([title, lessonId]) => {
        const result = await app.completeLesson(learner, at(50), {
          lessonId,
          studyDay: "2026-12-23",
        });
        return [title, result] as const;
      }),
    );
    return {
      xp: await app.readXp(learner, at(50)),
      completions: Object.fromEntries(completions),
    };
  }

  it("leaves Lesson Completions, Total XP and XP Balance as they were after editing and deleting Journeys", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const journeyId = await defaultJourney(learner, courseId);
    const [first, second] = await phaseIds(learner, journeyId);
    const modules = await moduleIdsOf(learner, courseId);
    const allLessons = await lessonIdsOf(learner, courseId);
    const completedTitles = [
      "Boas-vindas",
      "Constelações principais",
      "Checklist da noite",
    ];
    const completed = Object.fromEntries(
      completedTitles.map((title) => [title, allLessons[title] ?? ""]),
    );
    // Two Study Days, in Modules of both Phases.
    for (const [title, lessonId] of Object.entries(completed)) {
      const result = await app.completeLesson(learner, at(1), {
        lessonId,
        studyDay: title === "Checklist da noite" ? "2026-12-22" : "2026-12-23",
      });
      expect(result.status).toBe("completed");
    }
    const before = await app.readXp(learner, at(50));
    expect(before.totalXp).toBeGreaterThan(0);
    expect(before.xpBalance).toBe(before.totalXp);
    const earned = await earnings(learner, completed);
    expect(
      Object.values(earned.completions).map((item) => item.status),
    ).toEqual(["already_completed", "already_completed", "already_completed"]);

    await app.renameJourney(learner, at(2), { journeyId, title: "Nova" });
    await app.createPhase(learner, at(2), { journeyId, title: "Extra" });
    await app.renamePhase(learner, at(2), {
      journeyId,
      phaseId: first ?? "",
      title: "Renomeada",
    });
    await app.movePhase(learner, at(2), {
      journeyId,
      phaseId: second ?? "",
      toIndex: 0,
    });
    await app.moveModule(learner, at(2), {
      journeyId,
      moduleId: modules[OLHANDO] ?? "",
      toPhaseId: second ?? "",
      toIndex: 0,
    });
    expect(await earnings(learner, completed)).toEqual(earned);

    // Removing a Module with completed Lessons, then a Phase and a Journey.
    await app.removeModule(learner, at(3), {
      journeyId,
      moduleId: modules[OLHANDO] ?? "",
    });
    await app.removeModule(learner, at(3), {
      journeyId,
      moduleId: modules[PRIMEIRA_NOITE] ?? "",
    });
    expect(await earnings(learner, completed)).toEqual(earned);
    await app.deletePhase(learner, at(4), {
      journeyId,
      phaseId: second ?? "",
    });
    await app.deleteJourney(learner, at(5), { journeyId });

    expect(await app.readActiveJourney(learner, at(50))).toBeNull();
    expect(await earnings(learner, completed)).toEqual(earned);
    expect(await app.readXp(learner, at(50))).toEqual(before);

    // The Lessons still count as done in a Journey made afterwards.
    const again = await emptyJourney(learner, "Outra", 6);
    await app.createPhase(learner, at(6), { journeyId: again, title: "Fase" });
    const [phase] = await phaseIds(learner, again);
    for (const title of [OLHANDO, PRIMEIRA_NOITE]) {
      await app.addModule(learner, at(7), {
        journeyId: again,
        phaseId: phase ?? "",
        moduleId: modules[title] ?? "",
      });
    }
    const active = await app.readActiveJourney(learner, at(50));
    expect(
      active?.phases
        .flatMap((item) => item.modules)
        .map((module) => [module.title, module.completedLessonCount]),
    ).toEqual([
      [OLHANDO, 2],
      [PRIMEIRA_NOITE, 1],
    ]);
    expect(await app.readXp(learner, at(50))).toEqual(before);
  });

  it("makes an edited Journey the most recently updated one", async () => {
    const learner = await registerLearner(connection.db);
    const first = await emptyJourney(learner, "A", 1);
    await emptyJourney(learner, "B", 2);
    const third = await emptyJourney(learner, "C", 3);

    await app.createPhase(learner, at(10), { journeyId: third, title: "x" });
    const result = await app.deleteJourney(learner, at(11), {
      journeyId: first,
    });

    expect(result).toEqual({
      status: "deleted",
      activated: { id: third, title: "C" },
    });
  });
});

describe("The current Phase of an edited Journey", () => {
  async function lessonId(learner: Learner, courseId: string, title: string) {
    const modules = await moduleIdsOf(learner, courseId);
    for (const moduleId of Object.values(modules)) {
      const detail = await app.readCourseModule(learner, at(50), {
        courseId,
        moduleId,
      });
      for (const group of detail?.lessonGroups ?? []) {
        for (const item of group.lessons)
          if (item.title === title) return item.id;
      }
    }
    throw new Error(`No Lesson called ${title}`);
  }

  async function currentPhases(learner: Learner) {
    const active = await app.readActiveJourney(learner, at(50));
    return active?.phases.map((item) => ({
      title: item.title,
      current: item.current,
      completed: item.completed,
      loaded: item.modules.map((module) => module.lessons !== null),
    }));
  }

  it("skips an empty Phase, which is neither current nor done, and loads the next one", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const modules = await moduleIdsOf(learner, courseId);
    const journeyId = await emptyJourney(learner);
    await app.createPhase(learner, at(2), { journeyId, title: "Vazia" });
    await app.createPhase(learner, at(2), { journeyId, title: "Com aulas" });
    const [, withLessons] = await phaseIds(learner, journeyId);
    await app.addModule(learner, at(3), {
      journeyId,
      phaseId: withLessons ?? "",
      moduleId: modules[PRIMEIRA_NOITE] ?? "",
    });

    expect(await currentPhases(learner)).toEqual([
      { title: "Vazia", current: false, completed: false, loaded: [] },
      { title: "Com aulas", current: true, completed: false, loaded: [true] },
    ]);
  });

  it("follows the order of the Phases when they are reordered", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await defaultJourney(learner);
    const [, pratica] = await phaseIds(learner, journeyId);
    expect(await currentPhases(learner)).toMatchObject([
      { title: "Fundamentos", current: true },
      { title: "Prática", current: false },
    ]);

    await app.movePhase(learner, at(2), {
      journeyId,
      phaseId: pratica ?? "",
      toIndex: 0,
    });

    expect(await currentPhases(learner)).toEqual([
      { title: "Prática", current: true, completed: false, loaded: [true] },
      {
        title: "Fundamentos",
        current: false,
        completed: false,
        loaded: [false, false],
      },
    ]);

    // A done Phase is passed over, wherever it now is.
    const courseId = (await app.readCatalog(learner, at(50)))[0]?.id ?? "";
    for (const title of ["Checklist da noite", "Quiz final"]) {
      await app.completeLesson(learner, at(4), {
        lessonId: await lessonId(learner, courseId, title),
        studyDay: "2026-12-23",
      });
    }

    expect(await currentPhases(learner)).toEqual([
      { title: "Prática", current: false, completed: true, loaded: [false] },
      {
        title: "Fundamentos",
        current: true,
        completed: false,
        loaded: [true, true],
      },
    ]);
  });
});

describe("Reordering with a position that is not a number", () => {
  it("leaves the Phase where it is", async () => {
    const learner = await registerLearner(connection.db);
    const journeyId = await emptyJourney(learner);
    for (const title of ["A", "B"]) {
      await app.createPhase(learner, at(2), { journeyId, title });
    }
    const [first] = await phaseIds(learner, journeyId);

    await app.movePhase(learner, at(3), {
      journeyId,
      phaseId: first ?? "",
      toIndex: Number.NaN,
    });

    expect((await outline(learner, journeyId)).map((p) => p.title)).toEqual([
      "A",
      "B",
    ]);
  });
});
