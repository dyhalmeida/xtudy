import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { journey, phase, phaseModule } from "@/server/db/schema";
import {
  fictionalCourseMapContent,
  generateCourseMap,
} from "../../../tests/helpers/course-maps";
import { registerLearner } from "../../../tests/helpers/learners";
import { createApplication } from "./application";
import type { Learner } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);
const now = new Date("2026-12-23T15:00:00Z");

afterAll(() => connection.close());

async function importCourse(
  learner: Learner,
  content = fictionalCourseMapContent(),
): Promise<string> {
  const result = await app.importCourseMap(learner, now, { content });
  if (result.status !== "imported") {
    throw new Error(`Import failed: ${JSON.stringify(result)}`);
  }
  return result.courseId;
}

function mapWithSourceId(sourceId: string, withSections = true): string {
  const map = JSON.parse(fictionalCourseMapContent());
  map.course.sourceId = sourceId;
  if (!withSections) delete map.sections;
  return JSON.stringify(map);
}

async function startJourney(learner: Learner, courseId: string) {
  const result = await app.createDefaultJourney(learner, now, { courseId });
  if (result.status !== "created") throw new Error(result.status);
  return result;
}

describe("createDefaultJourney", () => {
  it("builds one Phase per section, named after it, holding its Modules in order", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);

    await startJourney(learner, courseId);
    const active = await app.readActiveJourney(learner, now);

    expect(active?.title).toBe("Curso Fictício de Astronomia de Bolso");
    expect(
      active?.phases.map((phase) => ({
        title: phase.title,
        modules: phase.modules.map((module) => ({
          title: module.title,
          lessonCount: module.lessonCount,
        })),
      })),
    ).toEqual([
      {
        title: "Fundamentos",
        modules: [
          { title: "Olhando para o céu", lessonCount: 3 },
          { title: "Ferramentas do observador", lessonCount: 2 },
        ],
      },
      {
        title: "Prática",
        modules: [{ title: "Primeira noite de observação", lessonCount: 2 }],
      },
    ]);
    expect(active?.phases[0]?.modules[0]?.videoDurationSeconds).toBe(1535);
    expect(active?.phases[0]?.modules[0]?.lessons).toHaveLength(3);
    expect(active?.phases[0]?.modules[0]?.lessons?.[0]).toMatchObject({
      type: "video",
      url: expect.stringMatching(/^https:\/\/cursos\.exemplo\.test\//),
    });
  });

  it("loads the Lessons of the current Phase only", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);

    await startJourney(learner, courseId);
    const active = await app.readActiveJourney(learner, now);

    expect(active?.phases.map((phase) => phase.current)).toEqual([true, false]);
    expect(
      active?.phases.map((phase) =>
        phase.modules.map((module) => module.lessons?.length ?? null),
      ),
    ).toEqual([[3, 2], [null]]);
  });

  it("builds one Phase per Module when the Course has no sections", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(
      learner,
      mapWithSourceId("flat", false),
    );

    await startJourney(learner, courseId);
    const active = await app.readActiveJourney(learner, now);

    expect(active?.phases.map((phase) => phase.title)).toEqual([
      "Olhando para o céu",
      "Ferramentas do observador",
      "Primeira noite de observação",
    ]);
    expect(active?.phases.map((phase) => phase.modules.length)).toEqual([
      1, 1, 1,
    ]);
  });

  it("makes the first Journey active and keeps it when later ones are created", async () => {
    const learner = await registerLearner(connection.db);
    const first = await importCourse(learner, mapWithSourceId("first"));
    const second = await importCourse(learner, mapWithSourceId("second"));

    const one = await startJourney(learner, first);
    const two = await startJourney(learner, second);
    const active = await app.readActiveJourney(learner, now);

    expect(one.active).toBe(true);
    expect(two.active).toBe(false);
    expect(active?.id).toBe(one.journeyId);
    const rows = await connection.db
      .select({ id: journey.id, active: journey.active })
      .from(journey)
      .where(eq(journey.learnerId, learner.id));
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.active)).toHaveLength(1);
  });

  it("keeps exactly one active Journey when two are created at once", async () => {
    const learner = await registerLearner(connection.db);
    const first = await importCourse(learner, mapWithSourceId("race-a"));
    const second = await importCourse(learner, mapWithSourceId("race-b"));

    const results = await Promise.all([
      app.createDefaultJourney(learner, now, { courseId: first }),
      app.createDefaultJourney(learner, now, { courseId: second }),
    ]);

    expect(
      results.filter((result) => result.status === "created" && result.active),
    ).toHaveLength(1);
  });

  it("reads nothing when the Learner has no Journey", async () => {
    const learner = await registerLearner(connection.db);
    await importCourse(learner);

    expect(await app.readActiveJourney(learner, now)).toBeNull();
  });

  it("refuses a Course that is not in the Learner's Catalog", async () => {
    const learner = await registerLearner(connection.db);

    for (const courseId of ["not-an-id", crypto.randomUUID()]) {
      expect(
        await app.createDefaultJourney(learner, now, { courseId }),
      ).toEqual({ status: "course_not_found" });
    }
    expect(await app.readActiveJourney(learner, now)).toBeNull();
  });

  it("does not let one Learner read or start a Journey from another Learner's Course", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const courseId = await importCourse(owner);
    await startJourney(owner, courseId);

    const attempt = await app.createDefaultJourney(intruder, now, {
      courseId,
    });
    const read = await app.readActiveJourney(intruder, now);

    expect(attempt).toEqual({ status: "course_not_found" });
    expect(read).toBeNull();
    const rows = await connection.db
      .select({ id: journey.id })
      .from(journey)
      .where(eq(journey.learnerId, intruder.id));
    expect(rows).toEqual([]);
    expect((await app.readActiveJourney(owner, now))?.phases).toHaveLength(2);
  });

  it("counts every Lesson of a 1,440-lesson Course and loads one Phase of them", async () => {
    const learner = await registerLearner(connection.db);
    const content = JSON.stringify(generateCourseMap());
    const courseId = await importCourse(learner, content);

    await startJourney(learner, courseId);
    const active = await app.readActiveJourney(learner, now);

    expect(active?.phases).toHaveLength(12);
    const modules = active?.phases.flatMap((phase) => phase.modules) ?? [];
    expect(modules).toHaveLength(120);
    expect(modules.reduce((sum, module) => sum + module.lessonCount, 0)).toBe(
      1_440,
    );
    expect(modules.flatMap((module) => module.lessons ?? [])).toHaveLength(120);
  });
});

describe("Journey database rules", () => {
  async function insertJourney(learnerId: string, active: boolean) {
    await connection.db
      .insert(journey)
      .values({ learnerId, title: "Jornada", active });
  }

  it("refuses a second active Journey for the same Learner", async () => {
    const learner = await registerLearner(connection.db);
    await insertJourney(learner.id, true);

    await expect(insertJourney(learner.id, true)).rejects.toThrow();
  });

  it("refuses a first Journey that is not active", async () => {
    const learner = await registerLearner(connection.db);

    await expect(insertJourney(learner.id, false)).rejects.toThrow();
  });

  it("refuses to deactivate the only active Journey", async () => {
    const learner = await registerLearner(connection.db);
    await insertJourney(learner.id, true);

    await expect(
      connection.db
        .update(journey)
        .set({ active: false })
        .where(eq(journey.learnerId, learner.id)),
    ).rejects.toThrow();
  });

  it("checks the previous owner too when a Journey changes Learner", async () => {
    const previous = await registerLearner(connection.db);
    const next = await registerLearner(connection.db);
    await insertJourney(previous.id, true);
    await connection.db.insert(journey).values({
      learnerId: previous.id,
      title: "Outra",
      active: false,
    });

    await expect(
      connection.db
        .update(journey)
        .set({ learnerId: next.id })
        .where(
          sql`${journey.learnerId} = ${previous.id} and ${journey.active}`,
        ),
    ).rejects.toThrow();
  });

  it("allows switching the active Journey inside one transaction", async () => {
    const learner = await registerLearner(connection.db);
    await insertJourney(learner.id, true);
    await connection.db.insert(journey).values({
      learnerId: learner.id,
      title: "Outra",
      active: false,
    });

    await connection.db.transaction(async (tx) => {
      await tx
        .update(journey)
        .set({ active: false })
        .where(eq(journey.learnerId, learner.id));
      await tx
        .update(journey)
        .set({ active: true })
        .where(
          sql`${journey.learnerId} = ${learner.id} and ${journey.title} = 'Outra'`,
        );
    });

    const [row] = await connection.db
      .select({ title: journey.title })
      .from(journey)
      .where(sql`${journey.learnerId} = ${learner.id} and ${journey.active}`);
    expect(row?.title).toBe("Outra");
  });

  it("refuses a Phase Module whose Journey is not the Journey of its Phase", async () => {
    const learner = await registerLearner(connection.db);
    const first = await importCourse(learner, mapWithSourceId("fk-a"));
    const second = await importCourse(learner, mapWithSourceId("fk-b"));
    const one = await startJourney(learner, first);
    const two = await startJourney(learner, second);
    const [phaseOfOne] = await connection.db
      .select({ id: phase.id })
      .from(phase)
      .where(eq(phase.journeyId, one.journeyId));
    const [moduleOfTwo] = await connection.db
      .select({ moduleId: phaseModule.moduleId })
      .from(phaseModule)
      .where(eq(phaseModule.journeyId, two.journeyId));

    await expect(
      connection.db.insert(phaseModule).values({
        phaseId: phaseOfOne?.id ?? "",
        journeyId: two.journeyId,
        moduleId: moduleOfTwo?.moduleId ?? "",
        position: 99,
      }),
    ).rejects.toThrow();
  });
});
