import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createApplication } from "@/server/application/application";
import { studyDayOf } from "@/server/application/study-day";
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
const fabi: GitHubAccount = {
  id: 3003,
  login: "fabi-journey",
  name: "Fabi Rocha",
  email: "fabi-journey@example.com",
};

/** The Lessons of the fictional Course's first Phase, "Fundamentos". */
const FIRST_PHASE = [
  "Boas-vindas",
  "Constelações principais",
  "Como ler uma carta celeste",
  "Binóculos ou telescópio?",
  "Aplicativos recomendados",
];

/** The home page's HTML without the markers React puts between text parts. */
async function homeTextOf(browser: Browser): Promise<string> {
  const html = await (await browser.fetch("/")).text();
  return html.replaceAll("<!-- -->", "");
}

describe("Home screen", () => {
  const connection = connectDatabase(inject("databaseUrl"));
  const app = createApplication(connection.db);
  let github: GitHubStandIn;
  let server: TestServer;
  let doraBrowser: Browser;
  let enzoBrowser: Browser;
  let fabiBrowser: Browser;
  let doraHome: string;

  async function learnerOf(account: GitHubAccount) {
    const [row] = await connection.db
      .select({ id: learner.id })
      .from(learner)
      .where(eq(learner.githubId, String(account.id)));
    return { id: row?.id ?? "" };
  }

  async function phaseIdsOf(account: GitHubAccount): Promise<string[]> {
    const active = await app.readActiveJourney(
      await learnerOf(account),
      new Date(),
    );
    return active?.phases.map((phase) => phase.id) ?? [];
  }

  async function startFictionalJourney(owner: { id: string }) {
    const imported = await app.importCourseMap(owner, new Date(), {
      content: fictionalCourseMapContent(),
    });
    if (imported.status !== "imported") throw new Error(imported.status);
    await app.createDefaultJourney(owner, new Date(), {
      courseId: imported.courseId,
    });
    return imported.courseId;
  }

  beforeAll(async () => {
    github = await startGitHubStandIn();
    server = await startServer({
      env: (baseUrl) => ({
        ...github.serverEnv,
        DATABASE_URL: inject("databaseUrl"),
        BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
        BETTER_AUTH_URL: baseUrl,
        ALLOWED_GITHUB_IDS: `${dora.id},${enzo.id},${fabi.id}`,
      }),
    });
    doraBrowser = new Browser(server.baseUrl);
    enzoBrowser = new Browser(server.baseUrl);
    fabiBrowser = new Browser(server.baseUrl);
    await signInWithGitHub(doraBrowser, github, dora);
    await signInWithGitHub(enzoBrowser, github, enzo);
    await signInWithGitHub(fabiBrowser, github, fabi);

    // The first home visit, before any Journey exists.
    doraHome = await (await doraBrowser.fetch("/")).text();

    await startFictionalJourney(await learnerOf(dora));

    // Fabi has completed every Lesson of the first Phase.
    const fabiLearner = await learnerOf(fabi);
    const courseId = await startFictionalJourney(fabiLearner);
    const outline = await app.readCourse(fabiLearner, new Date(), {
      courseId,
    });
    for (const module of outline?.sections[0]?.modules ?? []) {
      const detail = await app.readCourseModule(fabiLearner, new Date(), {
        courseId,
        moduleId: module.id,
      });
      for (const item of detail?.lessonGroups.flatMap((g) => g.lessons) ?? []) {
        if (!FIRST_PHASE.includes(item.title)) continue;
        await app.completeLesson(fabiLearner, new Date(), {
          lessonId: item.id,
          studyDay: studyDayOf(new Date()),
        });
      }
    }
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

  it("lists the Lessons of the current Phase only, and says where the other Phases load theirs from", async () => {
    const html = await (await doraBrowser.fetch("/")).text();
    const [, second] = await phaseIdsOf(dora);

    expect(html).toContain("Primeira noite de observação");
    expect(html).not.toContain("Checklist da noite");
    expect(html).toContain(`/api/jornada-ativa/fases/${second}/aulas`);
    expect(html).not.toMatch(/href="\/catalogo\/cursos\//);
  });

  it("loads the Lessons of a Phase that is not the current one when asked", async () => {
    const [, second] = await phaseIdsOf(dora);

    const response = await doraBrowser.fetch(
      `/api/jornada-ativa/fases/${second}/aulas`,
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(body).toEqual({
      modules: [
        expect.objectContaining({
          title: "Primeira noite de observação",
          courseTitle: "Curso Fictício de Astronomia de Bolso",
          lessons: [
            expect.objectContaining({
              title: "Checklist da noite",
              type: "video",
              durationMinutes: 10,
              xp: 10,
              completedOn: null,
              archived: false,
            }),
            expect.objectContaining({ type: "quiz", completedOn: null }),
          ],
        }),
      ],
    });
    expect(body.modules[0]).not.toHaveProperty("collapsed");
  });

  it("loads a Phase whose Lessons are all completed, with their completions", async () => {
    const [first] = await phaseIdsOf(fabi);

    const response = await fabiBrowser.fetch(
      `/api/jornada-ativa/fases/${first}/aulas`,
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(
      body.modules.flatMap((module: { lessons: { completedOn: string }[] }) =>
        module.lessons.map((item) => item.completedOn),
      ),
    ).toEqual(Array(5).fill(studyDayOf(new Date())));
  });

  it("loads no Lessons from another Learner's Journey", async () => {
    const [, second] = await phaseIdsOf(dora);

    const response = await enzoBrowser.fetch(
      `/api/jornada-ativa/fases/${second}/aulas`,
    );
    const text = await response.text();

    expect(response.status).toBe(404);
    expect(text).not.toContain("Checklist da noite");
  });

  it("loads no Lessons for a visitor", async () => {
    const [, second] = await phaseIdsOf(dora);
    const visitor = new Browser(server.baseUrl);
    const url = `/api/jornada-ativa/fases/${second}/aulas`;

    const withoutCookie = await visitor.fetch(url);
    visitor.setCookie("better-auth.session_token", "forged.value");
    const withCookie = await visitor.fetch(url);
    const text = await withCookie.text();

    expect(withoutCookie.status).toBe(307);
    expect(withoutCookie.headers.get("location")).toMatch(/\/entrar$/);
    expect(withCookie.status).toBe(401);
    expect(text).not.toContain("Checklist da noite");
  });

  it("opens Lessons on the original platform in a new tab", async () => {
    const html = await (await doraBrowser.fetch("/")).text();
    const anchor = html.match(
      /<a[^>]*href="https:\/\/cursos\.exemplo\.test\/astronomia\/aulas\/les-constellations"[^>]*>/,
    )?.[0];

    expect(anchor).toContain('target="_blank"');
    expect(anchor).toContain('rel="noopener noreferrer"');
  });

  it("offers to complete each Lesson of the current Phase, with its XP, and starts at zero", async () => {
    const html = await homeTextOf(doraBrowser);

    expect(html).toContain('aria-label="Concluir Constelações principais"');
    expect(html).toContain("22 XP");
    expect(html).toContain("0 de 7 aulas");
    expect(html).toMatch(/Estagiário[\s\S]*?0 XP/);
    expect(html).toContain("Jornada ativa · Fase 1 de 2");
  });

  it("shows completed Lessons, progress, Total XP and the XP Balance, and moves to the next Phase", async () => {
    const html = await homeTextOf(fabiBrowser);

    expect(html).toContain("Jornada ativa · Fase 2 de 2");
    expect(html).toContain("5 de 7 aulas");
    expect(html).toContain("Concluída");
    // 4 + 22 + 10 + 10 + 10 XP, as Total XP and as the XP Balance.
    expect(html).toMatch(/Estagiário[\s\S]*?56 XP/);
    expect(html).toMatch(/Saldo[\s\S]*?56 XP/);
    expect(html).toContain('aria-label="Concluir Checklist da noite"');
    expect(html).not.toContain("Constelações principais");
  });

  it("marks the current area in the navigation before the XP Balance is read", async () => {
    const html = await homeTextOf(doraBrowser);
    // The first navigation in the stream is the one sent before any read.
    const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0];

    expect(nav).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/"/);
    expect(nav).toContain("… XP");
  });

  it("shows another Learner nothing of the Journey", async () => {
    const html = await (await enzoBrowser.fetch("/")).text();

    expect(html).toContain("Você ainda não tem uma jornada");
    expect(html).not.toContain("Curso Fictício de Astronomia de Bolso");
    expect(html).not.toContain("Olhando para o céu");
  });
});
