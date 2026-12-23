import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import {
  fictionalCourseMapContent,
  generateCourseMap,
} from "../../../tests/helpers/course-maps";
import { registerLearner } from "../../../tests/helpers/learners";
import { type Application, createApplication } from "./application";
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

async function moduleIdsOf(
  application: Application,
  learner: Learner,
  courseId: string,
): Promise<string[]> {
  const course = await application.readCourse(learner, now, { courseId });
  return (
    course?.sections.flatMap((section) =>
      section.modules.map((module) => module.id),
    ) ?? []
  );
}

describe("readCourse", () => {
  it("outlines the Course by section and Module, in the platform's order", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);

    const course = await app.readCourse(learner, now, { courseId });

    expect(course).toMatchObject({
      id: courseId,
      title: "Curso Fictício de Astronomia de Bolso",
      url: "https://cursos.exemplo.test/astronomia",
      host: "cursos.exemplo.test",
      modules: 3,
      lessons: 7,
      videoDurationSeconds: 2145,
      videosWithoutDuration: 1,
    });
    expect(
      course?.sections.map((section) => ({
        title: section.title,
        modules: section.modules.map(
          ({
            title,
            lessons,
            videoDurationSeconds,
            videosWithoutDuration,
          }) => ({
            title,
            lessons,
            videoDurationSeconds,
            videosWithoutDuration,
          }),
        ),
      })),
    ).toEqual([
      {
        title: "Fundamentos",
        modules: [
          {
            title: "Olhando para o céu",
            lessons: 3,
            videoDurationSeconds: 1535,
            videosWithoutDuration: 0,
          },
          {
            title: "Ferramentas do observador",
            lessons: 2,
            videoDurationSeconds: 0,
            videosWithoutDuration: 1,
          },
        ],
      },
      {
        title: "Prática",
        modules: [
          {
            title: "Primeira noite de observação",
            lessons: 2,
            videoDurationSeconds: 610,
            videosWithoutDuration: 0,
          },
        ],
      },
    ]);
  });

  it("puts every Module in one untitled section when the map has none", async () => {
    const learner = await registerLearner(connection.db);
    const map = JSON.parse(fictionalCourseMapContent());
    delete map.sections;
    const courseId = await importCourse(learner, JSON.stringify(map));

    const course = await app.readCourse(learner, now, { courseId });

    expect(course?.sections).toHaveLength(1);
    expect(course?.sections[0]?.title).toBeNull();
    expect(course?.sections[0]?.modules).toHaveLength(3);
  });

  it("finds nothing for an identifier that is not a Course", async () => {
    const learner = await registerLearner(connection.db);

    expect(
      await app.readCourse(learner, now, { courseId: "not-a-uuid" }),
    ).toBeNull();
    expect(
      await app.readCourse(learner, now, {
        courseId: "00000000-0000-4000-8000-000000000000",
      }),
    ).toBeNull();
  });
});

describe("readCourseModule", () => {
  it("lists the Module's Lessons in order, by Lesson Group, with type, duration and link", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const [firstModuleId = "", secondModuleId = ""] = await moduleIdsOf(
      app,
      learner,
      courseId,
    );

    const module = await app.readCourseModule(learner, now, {
      courseId,
      moduleId: firstModuleId,
    });

    expect(module).toMatchObject({
      course: { id: courseId, title: "Curso Fictício de Astronomia de Bolso" },
      sectionTitle: "Fundamentos",
      title: "Olhando para o céu",
      number: 1,
      totalModules: 3,
      previous: null,
      next: { id: secondModuleId, title: "Ferramentas do observador" },
    });
    expect(module?.lessonGroups).toEqual([
      {
        label: null,
        lessons: [
          {
            id: expect.any(String),
            title: "Boas-vindas",
            type: "video",
            url: "https://cursos.exemplo.test/astronomia/aulas/les-welcome",
            durationSeconds: 245,
            archived: false,
          },
        ],
      },
      {
        label: "Mapas celestes",
        lessons: [
          {
            id: expect.any(String),
            title: "Constelações principais",
            type: "video",
            url: "https://cursos.exemplo.test/astronomia/aulas/les-constellations",
            durationSeconds: 1290,
            archived: false,
          },
          {
            id: expect.any(String),
            title: "Como ler uma carta celeste",
            type: "text",
            url: "https://cursos.exemplo.test/astronomia/aulas/les-star-chart",
            durationSeconds: null,
            archived: false,
          },
        ],
      },
    ]);
  });

  it("finds nothing for a Module of another Course", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(learner);
    const otherMap = JSON.parse(fictionalCourseMapContent());
    otherMap.course.sourceId = "course-other";
    const otherCourseId = await importCourse(learner, JSON.stringify(otherMap));
    const [otherModuleId = ""] = await moduleIdsOf(app, learner, otherCourseId);

    expect(
      await app.readCourseModule(learner, now, {
        courseId,
        moduleId: otherModuleId,
      }),
    ).toBeNull();
  });

  it("keeps a Course with more than 1,300 Lessons light to browse", async () => {
    const learner = await registerLearner(connection.db);
    const courseId = await importCourse(
      learner,
      JSON.stringify(generateCourseMap({ sourceId: "large-browse" })),
    );

    const courseStart = performance.now();
    const course = await app.readCourse(learner, now, { courseId });
    const courseMs = performance.now() - courseStart;
    const lastModuleId = course?.sections.at(-1)?.modules.at(-1)?.id ?? "";
    const moduleStart = performance.now();
    const module = await app.readCourseModule(learner, now, {
      courseId,
      moduleId: lastModuleId,
    });
    const moduleMs = performance.now() - moduleStart;

    console.info(
      `Large Course (1,440 Lessons): outline ${courseMs.toFixed(0)} ms (${JSON.stringify(course).length} bytes), Module ${moduleMs.toFixed(0)} ms (${JSON.stringify(module).length} bytes)`,
    );
    // The outline carries Module totals only; Lessons load one Module at a time.
    expect(course?.lessons).toBe(1440);
    expect(course?.sections).toHaveLength(12);
    expect(JSON.stringify(course)).not.toContain("Aula fictícia");
    expect(module?.number).toBe(120);
    expect(module?.lessonGroups.flatMap((group) => group.lessons)).toHaveLength(
      12,
    );
    expect(courseMs).toBeLessThan(1_000);
    expect(moduleMs).toBeLessThan(1_000);
  });
});

describe("Catalog isolation", () => {
  it("keeps each Learner's Catalog private, even for the same Course", async () => {
    const ana = await registerLearner(connection.db);
    const bruno = await registerLearner(connection.db);
    const anaCourseId = await importCourse(ana);
    const [anaModuleId = ""] = await moduleIdsOf(app, ana, anaCourseId);

    // Bruno sees nothing of Ana's, by listing or by identifier.
    expect(await app.readCatalog(bruno, now)).toEqual([]);
    expect(
      await app.readCourse(bruno, now, { courseId: anaCourseId }),
    ).toBeNull();
    expect(
      await app.readCourseModule(bruno, now, {
        courseId: anaCourseId,
        moduleId: anaModuleId,
      }),
    ).toBeNull();

    // Importing the same Course gives Bruno his own copy and leaves Ana's alone.
    const brunoMap = JSON.parse(fictionalCourseMapContent());
    brunoMap.course.title = "Cópia do Bruno";
    const brunoCourseId = await importCourse(bruno, JSON.stringify(brunoMap));

    expect(brunoCourseId).not.toBe(anaCourseId);
    expect(await app.readCatalog(ana, now)).toMatchObject([
      { id: anaCourseId, title: "Curso Fictício de Astronomia de Bolso" },
    ]);
    expect(await app.readCatalog(bruno, now)).toMatchObject([
      { id: brunoCourseId, title: "Cópia do Bruno" },
    ]);
    expect(
      await app.readCourse(ana, now, { courseId: brunoCourseId }),
    ).toBeNull();
  });
});
