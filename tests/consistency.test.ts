import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { addDays } from "@/lib/calendar-day";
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

const gabi: GitHubAccount = {
  id: 3101,
  login: "gabi-consistency",
  name: "Gabi Neves",
  email: "gabi-consistency@example.com",
};
const hugo: GitHubAccount = {
  id: 3102,
  login: "hugo-consistency",
  name: "Hugo Lima",
  email: "hugo-consistency@example.com",
};

/** The home page's HTML without the markers React puts between text parts. */
async function homeTextOf(browser: Browser): Promise<string> {
  const html = await (await browser.fetch("/")).text();
  return html.replaceAll("<!-- -->", "");
}

describe("Consistency Panel on the Journey", () => {
  const connection = connectDatabase(inject("databaseUrl"));
  const app = createApplication(connection.db);
  let github: GitHubStandIn;
  let server: TestServer;
  let gabiBrowser: Browser;
  let hugoBrowser: Browser;
  const now = new Date();
  const today = studyDayOf(now);
  const yesterday = addDays(today, -1);

  async function learnerOf(account: GitHubAccount) {
    const [row] = await connection.db
      .select({ id: learner.id })
      .from(learner)
      .where(eq(learner.githubId, String(account.id)));
    return { id: row?.id ?? "" };
  }

  async function startFictionalJourney(owner: { id: string }) {
    const imported = await app.importCourseMap(owner, now, {
      content: fictionalCourseMapContent(),
    });
    if (imported.status !== "imported") throw new Error(imported.status);
    await app.createDefaultJourney(owner, now, {
      courseId: imported.courseId,
    });
    const ids = new Map<string, string>();
    const outline = await app.readCourse(owner, now, {
      courseId: imported.courseId,
    });
    for (const module of outline?.sections.flatMap((s) => s.modules) ?? []) {
      const detail = await app.readCourseModule(owner, now, {
        courseId: imported.courseId,
        moduleId: module.id,
      });
      for (const item of detail?.lessonGroups.flatMap((g) => g.lessons) ?? []) {
        ids.set(item.title, item.id);
      }
    }
    return ids;
  }

  beforeAll(async () => {
    github = await startGitHubStandIn();
    server = await startServer({
      env: (baseUrl) => ({
        ...github.serverEnv,
        DATABASE_URL: inject("databaseUrl"),
        BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
        BETTER_AUTH_URL: baseUrl,
        ALLOWED_GITHUB_IDS: `${gabi.id},${hugo.id}`,
      }),
    });
    gabiBrowser = new Browser(server.baseUrl);
    hugoBrowser = new Browser(server.baseUrl);
    await signInWithGitHub(gabiBrowser, github, gabi);
    await signInWithGitHub(hugoBrowser, github, hugo);

    const gabiLearner = await learnerOf(gabi);
    const ids = await startFictionalJourney(gabiLearner);
    // Yesterday: a 245 s video. Today: a text, which has no Study Time.
    await app.completeLesson(gabiLearner, now, {
      lessonId: ids.get("Boas-vindas") ?? "",
      studyDay: yesterday,
    });
    await app.completeLesson(gabiLearner, now, {
      lessonId: ids.get("Como ler uma carta celeste") ?? "",
      studyDay: today,
    });

    await startFictionalJourney(await learnerOf(hugo));
  });

  afterAll(async () => {
    await server?.stop();
    await github?.stop();
    await connection.close();
  });

  it("shows the current and best Streak from the Lesson Completions", async () => {
    const html = await homeTextOf(gabiBrowser);

    expect(html).toContain("Constância");
    expect(html).toMatch(/Sequência<\/dt><dd[^>]*>2 dias/);
    expect(html).toMatch(/Recorde<\/dt><dd[^>]*>2 dias/);
  });

  it("marks each day with its Study Time in words, a 0-minute Study Day included", async () => {
    const html = await homeTextOf(gabiBrowser);

    expect(html).toMatch(/aria-label="[^"]*: 5 min de estudo"/);
    expect(html).toMatch(/aria-label="[^"]*: 0 min de estudo \(hoje\)"/);
    expect(html).toContain('data-level="1"');
  });

  it("offers the full year on demand and shows the Rest Days in stock", async () => {
    const html = await homeTextOf(gabiBrowser);

    expect(html).toContain("Ver ano inteiro");
    expect(html).toMatch(/Descanso<\/dt><dd[^>]*>0 de 2/);
  });

  it("shows another Learner an empty panel and no Streak", async () => {
    const html = await homeTextOf(hugoBrowser);

    expect(html).toMatch(/Sequência<\/dt><dd[^>]*>0 dias/);
    expect(html).not.toMatch(/aria-label="[^"]*: \d+ min de estudo"/);
  });
});
