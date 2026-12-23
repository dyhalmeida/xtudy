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
  id: 3001,
  login: "dora-journey",
  name: "Dora Reis",
  email: "dora-journey@example.com",
};
const enzo: GitHubAccount = {
  id: 3002,
  login: "enzo-journey",
  name: "Enzo Melo",
  email: "enzo-journey@example.com",
};

describe("Home screen", () => {
  const connection = connectDatabase(inject("databaseUrl"));
  const app = createApplication(connection.db);
  let github: GitHubStandIn;
  let server: TestServer;
  let doraBrowser: Browser;
  let enzoBrowser: Browser;
  let doraHome: string;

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

    // The first home visit, before any Journey exists.
    doraHome = await (await doraBrowser.fetch("/")).text();

    const [row] = await connection.db
      .select({ id: learner.id })
      .from(learner)
      .where(eq(learner.githubId, String(dora.id)));
    const owner = { id: row?.id ?? "" };
    const imported = await app.importCourseMap(owner, new Date(), {
      content: fictionalCourseMapContent(),
    });
    if (imported.status !== "imported") throw new Error(imported.status);
    await app.createDefaultJourney(owner, new Date(), {
      courseId: imported.courseId,
    });
  });

  afterAll(async () => {
    await server?.stop();
    await github?.stop();
    await connection.close();
  });

  it("points to the Catalog while the Learner has no Journey", () => {
    expect(doraHome).toContain("Você ainda não tem uma jornada");
    expect(doraHome).toMatch(/href="\/catalogo"/);
  });

  it("shows the Active Journey with its Phases, Modules, Lesson Groups and Lessons", async () => {
    const html = await (await doraBrowser.fetch("/")).text();

    expect(html).toContain("Curso Fictício de Astronomia de Bolso");
    expect(html).toContain("Fundamentos");
    expect(html).toContain("Prática");
    expect(html).toContain("Olhando para o céu");
    expect(html).toContain("Mapas celestes");
    expect(html).toContain("Constelações principais");
    expect(html).not.toContain("Você ainda não tem uma jornada");
  });

  it("lists the Lessons of the current Phase only and links to the other Modules", async () => {
    const html = await (await doraBrowser.fetch("/")).text();

    expect(html).toContain("Primeira noite de observação");
    expect(html).not.toContain("Checklist da noite");
    expect(html).toMatch(
      /href="\/catalogo\/cursos\/[0-9a-f-]+\/modulos\/[0-9a-f-]+"/,
    );
  });

  it("opens Lessons on the original platform in a new tab", async () => {
    const html = await (await doraBrowser.fetch("/")).text();
    const anchor = html.match(
      /<a[^>]*href="https:\/\/cursos\.exemplo\.test\/astronomia\/aulas\/les-constellations"[^>]*>/,
    )?.[0];

    expect(anchor).toContain('target="_blank"');
    expect(anchor).toContain('rel="noopener noreferrer"');
  });

  it("invents no XP or progress while those do not exist", async () => {
    const html = await (await doraBrowser.fetch("/")).text();

    expect(html).not.toMatch(/\d\s*XP/);
    expect(html).not.toContain("Concluir ");
  });

  it("shows another Learner nothing of the Journey", async () => {
    const html = await (await enzoBrowser.fetch("/")).text();

    expect(html).toContain("Você ainda não tem uma jornada");
    expect(html).not.toContain("Curso Fictício de Astronomia de Bolso");
    expect(html).not.toContain("Olhando para o céu");
  });
});
