import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createApplication } from "@/server/application/application";
import { connectDatabase } from "@/server/db/client";
import { learner } from "@/server/db/schema";
import { Browser } from "./helpers/browser";
import { fictionalCourseMapContent } from "./helpers/course-maps";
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

  it("keeps the sign-in page working under the dark theme", async () => {
    const response = await fetch(`${server.baseUrl}/entrar`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("Entrar com GitHub");
    expect(html).not.toContain('aria-label="Áreas"');
  });
});
