import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { journey } from "@/server/db/schema";
import { fictionalCourseMapContent } from "../../../tests/helpers/course-maps";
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
  sourceId = "astronomia",
): Promise<string> {
  const result = await app.importCourseMap(learner, at(0), {
    content: mapWithSourceId(sourceId),
  });
  if (result.status !== "imported") throw new Error(result.status);
  return result.courseId;
}

async function newJourney(learner: Learner, title: string, minute: number) {
  const result = await app.createJourney(learner, at(minute), { title });
  if (result.status !== "created") throw new Error(result.status);
  return result;
}

async function journeys(learner: Learner) {
  return app.listJourneys(learner, at(59));
}

describe("createJourney", () => {
  it("creates an empty Journey, active when it is the Learner's first", async () => {
    const learner = await registerLearner(connection.db);

    const first = await newJourney(learner, "  Minha jornada  ", 1);
    const second = await newJourney(learner, "Outra", 2);

    expect(first.active).toBe(true);
    expect(second.active).toBe(false);
    const detail = await app.readJourney(learner, at(3), {
      journeyId: first.journeyId,
    });
    expect(detail).toMatchObject({
      title: "Minha jornada",
      active: true,
      phases: [],
    });
    expect((await app.readActiveJourney(learner, at(3)))?.id).toBe(
      first.journeyId,
    );
  });

  it("refuses an empty, blank, NUL or oversized title", async () => {
    const learner = await registerLearner(connection.db);

    for (const title of ["", "   ", "a\u0000b", "x".repeat(201)]) {
      expect(await app.createJourney(learner, at(1), { title })).toEqual({
        status: "invalid_title",
      });
    }
    expect(await journeys(learner)).toEqual([]);
  });

  it("keeps exactly one active Journey when several are created at once", async () => {
    const learner = await registerLearner(connection.db);

    await Promise.all(
      ["A", "B", "C"].map((title, index) => newJourney(learner, title, index)),
    );

    expect(
      (await journeys(learner)).filter((item) => item.active),
    ).toHaveLength(1);
  });
});

describe("listJourneys", () => {
  it("lists the active Journey first, then the most recently updated, with totals", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    await newJourney(learner, "Primeira", 1);
    const second = await newJourney(learner, "Segunda", 2);
    const third = await app.createDefaultJourney(learner, at(3), { courseId });
    if (third.status !== "created") throw new Error(third.status);

    const list = await journeys(learner);

    expect(list.map((item) => item.title)).toEqual([
      "Primeira",
      "Curso Fictício de Astronomia de Bolso",
      "Segunda",
    ]);
    expect(list[1]).toMatchObject({
      id: third.journeyId,
      active: false,
      phases: 2,
      modules: 3,
      lessons: 7,
      videoDurationSeconds: 2145,
    });
    expect(list[2]).toMatchObject({
      id: second.journeyId,
      phases: 0,
      modules: 0,
      lessons: 0,
    });
  });

  it("lists nothing of another Learner", async () => {
    const owner = await registerLearner(connection.db);
    const other = await registerLearner(connection.db);
    await newJourney(owner, "Minha", 1);

    expect(await journeys(other)).toEqual([]);
  });
});

describe("readJourney", () => {
  it("reads nothing for an unknown, malformed or foreign Journey", async () => {
    const owner = await registerLearner(connection.db);
    const other = await registerLearner(connection.db);
    const mine = await newJourney(owner, "Minha", 1);

    for (const journeyId of ["not-an-id", crypto.randomUUID()]) {
      expect(await app.readJourney(owner, at(2), { journeyId })).toBeNull();
    }
    expect(
      await app.readJourney(other, at(2), { journeyId: mine.journeyId }),
    ).toBeNull();
  });
});

describe("renameJourney", () => {
  it("renames the Journey and refuses a bad title", async () => {
    const learner = await registerLearner(connection.db);
    const { journeyId } = await newJourney(learner, "Antes", 1);

    expect(
      await app.renameJourney(learner, at(2), { journeyId, title: " Depois " }),
    ).toEqual({ status: "renamed" });
    expect(
      await app.renameJourney(learner, at(3), { journeyId, title: " " }),
    ).toEqual({ status: "invalid_title" });

    expect((await journeys(learner))[0]?.title).toBe("Depois");
  });

  it("does not rename the Journey of another Learner", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const { journeyId } = await newJourney(owner, "Minha", 1);

    expect(
      await app.renameJourney(intruder, at(2), { journeyId, title: "Roubada" }),
    ).toEqual({ status: "not_found" });

    expect((await journeys(owner))[0]?.title).toBe("Minha");
  });
});

describe("activateJourney", () => {
  it("makes another Journey the active one and leaves exactly one", async () => {
    const learner = await registerLearner(connection.db);
    const first = await newJourney(learner, "Primeira", 1);
    const second = await newJourney(learner, "Segunda", 2);

    expect(
      await app.activateJourney(learner, at(3), {
        journeyId: second.journeyId,
      }),
    ).toEqual({ status: "activated" });

    expect((await app.readActiveJourney(learner, at(4)))?.id).toBe(
      second.journeyId,
    );
    const list = await journeys(learner);
    expect(list.filter((item) => item.active).map((item) => item.id)).toEqual([
      second.journeyId,
    ]);
    expect(list.map((item) => item.id)).toContain(first.journeyId);
  });

  it("reports a Journey that is already active", async () => {
    const learner = await registerLearner(connection.db);
    const { journeyId } = await newJourney(learner, "Primeira", 1);

    expect(await app.activateJourney(learner, at(2), { journeyId })).toEqual({
      status: "already_active",
    });
  });

  it("refuses the Journey of another Learner and keeps the active one", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const mine = await newJourney(owner, "Minha", 1);
    const theirs = await newJourney(intruder, "Deles", 1);

    expect(
      await app.activateJourney(intruder, at(2), { journeyId: mine.journeyId }),
    ).toEqual({ status: "not_found" });
    expect(
      await app.activateJourney(intruder, at(2), { journeyId: "not-an-id" }),
    ).toEqual({ status: "not_found" });

    expect((await app.readActiveJourney(intruder, at(3)))?.id).toBe(
      theirs.journeyId,
    );
    expect((await app.readActiveJourney(owner, at(3)))?.id).toBe(
      mine.journeyId,
    );
  });

  it("keeps exactly one active Journey under concurrent activations", async () => {
    const learner = await registerLearner(connection.db);
    await newJourney(learner, "A", 1);
    const b = await newJourney(learner, "B", 2);
    const c = await newJourney(learner, "C", 3);

    await Promise.all([
      app.activateJourney(learner, at(4), { journeyId: b.journeyId }),
      app.activateJourney(learner, at(4), { journeyId: c.journeyId }),
    ]);

    expect(
      (await journeys(learner)).filter((item) => item.active),
    ).toHaveLength(1);
  });
});

describe("deleteJourney", () => {
  it("deletes an inactive Journey and keeps the active one", async () => {
    const learner = await registerLearner(connection.db);
    const first = await newJourney(learner, "Primeira", 1);
    const second = await newJourney(learner, "Segunda", 2);

    expect(
      await app.deleteJourney(learner, at(3), { journeyId: second.journeyId }),
    ).toEqual({ status: "deleted", activated: null });

    expect((await journeys(learner)).map((item) => item.id)).toEqual([
      first.journeyId,
    ]);
    expect((await app.readActiveJourney(learner, at(4)))?.id).toBe(
      first.journeyId,
    );
  });

  it("activates the most recently updated Journey, and says which, when the active one is deleted", async () => {
    const learner = await registerLearner(connection.db);
    const first = await newJourney(learner, "Primeira", 1);
    const second = await newJourney(learner, "Segunda", 5);
    await newJourney(learner, "Terceira", 3);

    const result = await app.deleteJourney(learner, at(6), {
      journeyId: first.journeyId,
    });

    expect(result).toEqual({
      status: "deleted",
      activated: { id: second.journeyId, title: "Segunda" },
    });
    expect((await app.readActiveJourney(learner, at(7)))?.id).toBe(
      second.journeyId,
    );
  });

  it("leaves the Learner with no Journey after deleting the last one", async () => {
    const learner = await registerLearner(connection.db);
    const { journeyId } = await newJourney(learner, "Única", 1);

    expect(await app.deleteJourney(learner, at(2), { journeyId })).toEqual({
      status: "deleted",
      activated: null,
    });

    expect(await app.readActiveJourney(learner, at(3))).toBeNull();
    expect(await journeys(learner)).toEqual([]);
  });

  it("does not delete the Journey of another Learner", async () => {
    const owner = await registerLearner(connection.db);
    const intruder = await registerLearner(connection.db);
    const { journeyId } = await newJourney(owner, "Minha", 1);

    expect(await app.deleteJourney(intruder, at(2), { journeyId })).toEqual({
      status: "not_found",
    });

    expect(await journeys(owner)).toHaveLength(1);
  });

  it("keeps exactly one active Journey when the active one is deleted twice at once", async () => {
    const learner = await registerLearner(connection.db);
    const first = await newJourney(learner, "A", 1);
    await newJourney(learner, "B", 2);
    await newJourney(learner, "C", 3);

    await Promise.all([
      app.deleteJourney(learner, at(4), { journeyId: first.journeyId }),
      app.deleteJourney(learner, at(4), { journeyId: first.journeyId }),
    ]);

    const rows = await connection.db
      .select({ active: journey.active })
      .from(journey)
      .where(eq(journey.learnerId, learner.id));
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.active)).toHaveLength(1);
  });
});
