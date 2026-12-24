import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase, type Database } from "@/server/db/client";
import { lesson } from "@/server/db/schema";
import {
  fictionalCourseMap,
  fictionalCourseMapContent,
  generateCourseMap,
} from "../../../tests/helpers/course-maps";
import { registerLearner } from "../../../tests/helpers/learners";
import { createApplication } from "./application";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);
const now = new Date("2026-12-23T15:00:00Z");

afterAll(() => connection.close());

describe("previewCourseMap", () => {
  it("summarises sections, Modules, Lessons and hours, flagging videos without a duration", async () => {
    const learner = await registerLearner(connection.db);

    const result = await app.previewCourseMap(learner, now, {
      content: fictionalCourseMapContent(),
    });

    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.preview).toMatchObject({
      title: "Curso Fictício de Astronomia de Bolso",
      host: "cursos.exemplo.test",
      completeness: "complete",
      sections: 2,
      modules: 3,
      lessons: 7,
      lessonsByType: { video: 4, text: 1, link: 1, quiz: 1 },
      videoDurationSeconds: 2145,
      videosWithoutDuration: [
        {
          moduleTitle: "Ferramentas do observador",
          lessonTitle: "Binóculos ou telescópio?",
        },
      ],
    });
    expect(result.preview.structure).toEqual([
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

  it("saves nothing", async () => {
    const learner = await registerLearner(connection.db);

    await app.previewCourseMap(learner, now, {
      content: fictionalCourseMapContent(),
    });

    expect(await app.readCatalog(learner, now)).toEqual([]);
  });

  it("refuses a file that is not JSON", async () => {
    const learner = await registerLearner(connection.db);

    const result = await app.previewCourseMap(learner, now, {
      content: "isto não é JSON",
    });

    expect(result).toEqual({ status: "unreadable" });
  });

  it("refuses an invalid Course Map with problems in pt-BR", async () => {
    const learner = await registerLearner(connection.db);
    const map = fictionalCourseMap();
    map.modules[1].lessons[0].url = "http://cursos.exemplo.test/aula";

    const result = await app.previewCourseMap(learner, now, {
      content: JSON.stringify(map),
    });

    expect(result).toEqual({
      status: "invalid",
      problems: [
        {
          where:
            "Módulo 2 “Ferramentas do observador” › Aula 1 “Binóculos ou telescópio?” › link",
          problem: "Link inválido: use um endereço https completo.",
        },
      ],
    });
  });
});

describe("importCourseMap", () => {
  it("adds the Course to the Learner's Catalog", async () => {
    const learner = await registerLearner(connection.db);

    const result = await app.importCourseMap(learner, now, {
      content: fictionalCourseMapContent(),
    });

    expect(result.status).toBe("imported");
    expect(await app.readCatalog(learner, now)).toEqual([
      {
        id: result.status === "imported" ? result.courseId : "",
        title: "Curso Fictício de Astronomia de Bolso",
        host: "cursos.exemplo.test",
        modules: 3,
        lessons: 7,
        videoDurationSeconds: 2145,
        videosWithoutDuration: 1,
      },
    ]);
  });

  it("validates the map again and saves nothing when it is invalid", async () => {
    const learner = await registerLearner(connection.db);
    const map = fictionalCourseMap();
    map.modules[0].lessons = [];

    const result = await app.importCourseMap(learner, now, {
      content: JSON.stringify(map),
    });

    expect(result.status).toBe("invalid");
    expect(await app.readCatalog(learner, now)).toEqual([]);
  });

  it("re-imports a Course already in the Catalog instead of adding it twice", async () => {
    const learner = await registerLearner(connection.db);
    const first = await app.importCourseMap(learner, now, {
      content: fictionalCourseMapContent(),
    });
    const renamed = fictionalCourseMap();
    renamed.course.title = "Outro título, mesmo curso";

    const preview = await app.previewCourseMap(learner, now, {
      content: JSON.stringify(renamed),
    });
    const second = await app.importCourseMap(learner, now, {
      content: JSON.stringify(renamed),
    });

    const courseId = first.status === "imported" ? first.courseId : "";
    expect(preview).toMatchObject({
      status: "update_ready",
      update: { courseId, title: "Curso Fictício de Astronomia de Bolso" },
    });
    expect(second).toMatchObject({ status: "updated", courseId });
    expect(await app.readCatalog(learner, now)).toMatchObject([
      { id: courseId, title: "Outro título, mesmo curso" },
    ]);
  });

  it("leaves nothing behind when saving fails halfway", async () => {
    const learner = await registerLearner(connection.db);
    const failing = createApplication(failingOnLessons(connection.db));

    await expect(
      failing.importCourseMap(learner, now, {
        content: fictionalCourseMapContent(),
      }),
    ).rejects.toThrow("disk full");

    expect(await app.readCatalog(learner, now)).toEqual([]);
    const retry = await app.importCourseMap(learner, now, {
      content: fictionalCourseMapContent(),
    });
    expect(retry.status).toBe("imported");
  });

  it("imports a map with more than 1,300 Lessons in reasonable time", async () => {
    const learner = await registerLearner(connection.db);
    const map = generateCourseMap({ sourceId: "large-import" });
    const content = JSON.stringify(map);

    const previewStart = performance.now();
    const preview = await app.previewCourseMap(learner, now, { content });
    const previewMs = performance.now() - previewStart;
    const importStart = performance.now();
    const result = await app.importCourseMap(learner, now, { content });
    const importMs = performance.now() - importStart;

    console.info(
      `Large map (1,440 Lessons, ${Math.round(content.length / 1024)} KB): preview ${previewMs.toFixed(0)} ms, import ${importMs.toFixed(0)} ms`,
    );
    expect(preview.status).toBe("ready");
    expect(result.status).toBe("imported");
    expect(importMs).toBeLessThan(5_000);
    expect(await app.readCatalog(learner, now)).toMatchObject([
      { modules: 120, lessons: 1440 },
    ]);
  });
});

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * A database whose transactions fail when Lessons are inserted, after the
 * Course and its Modules were written.
 */
function failingOnLessons(db: Database): Database {
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property !== "transaction")
        return Reflect.get(target, property, receiver);
      return (run: (tx: Transaction) => Promise<unknown>) =>
        target.transaction((tx) =>
          run(
            new Proxy(tx, {
              get(inner, name, innerReceiver) {
                if (name !== "insert") {
                  return Reflect.get(inner, name, innerReceiver);
                }
                return (table: unknown) => {
                  if (table === lesson) throw new Error("disk full");
                  return inner.insert(table as typeof lesson);
                };
              },
            }),
          ),
        );
    },
  });
}
