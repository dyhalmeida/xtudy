import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createApplication } from "@/server/application/application";
import { completableStudyDays } from "@/server/application/study-day";
import { connectDatabase } from "@/server/db/client";
import { learner } from "@/server/db/schema";
import { Browser } from "./helpers/browser";
import {
  fictionalCourseMapContent,
  generateCourseMap,
} from "./helpers/course-maps";
import {
  type GitHubAccount,
  type GitHubStandIn,
  startGitHubStandIn,
} from "./helpers/github-stand-in";
import { startServer, type TestServer } from "./helpers/server";
import { signInWithGitHub } from "./helpers/sign-in";

const dora: GitHubAccount = {
  id: 2001,
  login: "dora-reis",
  name: "Dora Reis",
  email: "dora@example.com",
};
const enzo: GitHubAccount = {
  id: 2002,
  login: "enzo-melo",
  name: "Enzo Melo",
  email: "enzo@example.com",
};

const COURSE_TITLE = "Curso Fictício de Astronomia de Bolso";

describe("Catalog pages", () => {
  const connection = connectDatabase(inject("databaseUrl"));
  const app = createApplication(connection.db);
  let github: GitHubStandIn;
  let server: TestServer;
  let doraBrowser: Browser;
  let enzoBrowser: Browser;
  let courseId = "";
  let moduleId = "";

  async function learnerOf(account: GitHubAccount) {
    const [row] = await connection.db
      .select({ id: learner.id })
      .from(learner)
      .where(eq(learner.githubId, String(account.id)));
    return { id: row?.id ?? "" };
  }

  beforeAll(async () => {
    github = await startGitHubStandIn();
    server = await startServer({
      env: (baseUrl) => ({
        ...github.serverEnv,
        DATABASE_URL: inject("databaseUrl"),
        BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
        BETTER_AUTH_URL: baseUrl,
        ALLOWED_GITHUB_IDS: `${dora.id},${enzo.id}`,
      }),
    });
    doraBrowser = new Browser(server.baseUrl);
    enzoBrowser = new Browser(server.baseUrl);
    await signInWithGitHub(doraBrowser, github, dora);
    await signInWithGitHub(enzoBrowser, github, enzo);

    // Uploading goes through a client-side Server Action call, so the Course
    // enters Dora's Catalog through the application layer instead.
    const [row] = await connection.db
      .select({ id: learner.id })
      .from(learner)
      .where(eq(learner.githubId, String(dora.id)));
    const result = await app.importCourseMap(
      { id: row?.id ?? "" },
      new Date(),
      { content: fictionalCourseMapContent() },
    );
    if (result.status !== "imported") throw new Error(result.status);
    courseId = result.courseId;
    const course = await app.readCourse({ id: row?.id ?? "" }, new Date(), {
      courseId,
    });
    moduleId = course?.sections[0]?.modules[0]?.id ?? "";
  });

  afterAll(async () => {
    await server?.stop();
    await github?.stop();
    await connection.close();
  });

  it("shows the Learner's Catalog in the dark app shell", async () => {
    const response = await doraBrowser.fetch("/catalogo");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toMatch(/<html[^>]*class="[^"]*\bdark\b/);
    expect(html).toContain('aria-label="Áreas"');
    expect(html).toContain(COURSE_TITLE);
    expect(html).toContain(
      "3 módulos · 7 aulas · 36 min · 1 vídeo sem duração",
    );
  });

  it("browses the Course by Module, Lesson Group and Lesson", async () => {
    const course = await (
      await doraBrowser.fetch(`/catalogo/cursos/${courseId}`)
    ).text();
    const module = await (
      await doraBrowser.fetch(
        `/catalogo/cursos/${courseId}/modulos/${moduleId}`,
      )
    ).text();

    expect(course).toContain("Fundamentos");
    expect(course).toContain("Ferramentas do observador");
    expect(course).toContain("1 vídeo sem duração");
    expect(module).toContain("Olhando para o céu");
    expect(module).toContain("Mapas celestes");
    expect(module).toContain("Constelações principais");
    expect(module).toContain(
      'href="https://cursos.exemplo.test/astronomia/aulas/les-constellations"',
    );
  });

  it("shows nothing of one Learner's Catalog to another", async () => {
    const catalog = await (await enzoBrowser.fetch("/catalogo")).text();
    const course = await (
      await enzoBrowser.fetch(`/catalogo/cursos/${courseId}`)
    ).text();
    const module = await (
      await enzoBrowser.fetch(
        `/catalogo/cursos/${courseId}/modulos/${moduleId}`,
      )
    ).text();

    expect(catalog).toContain("Seu catálogo está vazio");
    for (const html of [catalog, course, module]) {
      expect(html).not.toContain(COURSE_TITLE);
      expect(html).not.toContain("Olhando para o céu");
    }
  });

  it("archives a Course from its page, finds it under Arquivados and restores it", async () => {
    const dora_ = await learnerOf(dora);
    const map = generateCourseMap({
      sourceId: "archivable",
      sections: 1,
      modulesPerSection: 1,
      lessonsPerModule: 1,
    });
    const imported = await app.importCourseMap(dora_, new Date(), {
      content: JSON.stringify(map),
    });
    if (imported.status !== "imported") throw new Error(imported.status);
    const page = `/catalogo/cursos/${imported.courseId}`;
    const title = map.course.title;

    const archived = await doraBrowser.submitFormWith(page, "Arquivar curso");
    expect(archived.status).toBe(303);
    expect(archived.headers.get("location")).toContain("aviso=curso-arquivado");

    const catalog = await (await doraBrowser.fetch("/catalogo")).text();
    const [list = "", archivedSection = ""] = catalog.split("Arquivados");
    expect(list).not.toContain(title);
    expect(archivedSection).toContain(title);
    expect(await (await doraBrowser.fetch(page)).text()).toContain(
      "Restaurar curso",
    );

    const restored = await doraBrowser.submitFormWith(page, "Restaurar curso");
    expect(restored.headers.get("location")).toContain("curso-restaurado");
    const after = await (await doraBrowser.fetch("/catalogo")).text();
    expect(after).toContain(title);
    expect(after).not.toContain("Arquivados");
  });

  it("explains why a Course with completions cannot be deleted", async () => {
    const dora_ = await learnerOf(dora);
    const outline = await app.readCourse(dora_, new Date(), { courseId });
    const first = await app.readCourseModule(dora_, new Date(), {
      courseId,
      moduleId,
    });
    const lessonId = first?.lessonGroups[0]?.lessons[0]?.id ?? "";
    const completed = await app.completeLesson(dora_, new Date(), {
      lessonId,
      studyDay: completableStudyDays(new Date())[0] ?? "",
    });
    expect(completed.status).toBe("completed");
    expect(outline?.completedLessons).toBe(0);

    const html = await (
      await doraBrowser.fetch(`/catalogo/cursos/${courseId}`)
    ).text();

    expect(html).toContain("Este curso não pode ser excluído.");
    expect(html).toContain("Arquivar curso");
    expect(html).not.toContain(">Excluir curso<");
  });

  it("keeps the sign-in page working under the dark theme", async () => {
    const response = await fetch(`${server.baseUrl}/entrar`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("Entrar com GitHub");
    expect(html).not.toContain('aria-label="Áreas"');
  });
});
