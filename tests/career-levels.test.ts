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
import { completeVideos } from "./helpers/study";

const accounts = {
  /** 1,250 XP: Júnior I, 1,450 XP short of Júnior II. */
  ivo: {
    id: 3201,
    login: "ivo-levels",
    name: "Ivo Prado",
    email: "ivo-levels@example.com",
  },
  /** 27,600 XP: Principal, the last level. */
  jade: {
    id: 3202,
    login: "jade-levels",
    name: "Jade Luz",
    email: "jade-levels@example.com",
  },
  /** No XP yet. */
  kai: {
    id: 3203,
    login: "kai-levels",
    name: "Kai Moura",
    email: "kai-levels@example.com",
  },
} satisfies Record<string, GitHubAccount>;

/** A video lasts 24 hours at most, so large totals come in several videos. */
function videosOf(xp: number): number[] {
  const minutes: number[] = [];
  for (let left = xp; left > 0; left -= 1400)
    minutes.push(Math.min(left, 1400));
  return minutes;
}

describe("Career Levels on the Journey", () => {
  const connection = connectDatabase(inject("databaseUrl"));
  const app = createApplication(connection.db);
  let github: GitHubStandIn;
  let server: TestServer;
  const browsers = {} as Record<keyof typeof accounts, Browser>;

  async function homeOf(name: keyof typeof accounts, path = "/") {
    const html = await (await browsers[name].fetch(path)).text();
    return html.replaceAll("<!-- -->", "");
  }

  beforeAll(async () => {
    github = await startGitHubStandIn();
    server = await startServer({
      env: (baseUrl) => ({
        ...github.serverEnv,
        DATABASE_URL: inject("databaseUrl"),
        BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
        BETTER_AUTH_URL: baseUrl,
        ALLOWED_GITHUB_IDS: Object.values(accounts)
          .map((account) => account.id)
          .join(","),
      }),
    });
    const now = new Date();
    const xpOf = { ivo: 1250, jade: 27600, kai: 0 };
    for (const [name, account] of Object.entries(accounts) as [
      keyof typeof accounts,
      GitHubAccount,
    ][]) {
      browsers[name] = new Browser(server.baseUrl);
      await signInWithGitHub(browsers[name], github, account);
      const [row] = await connection.db
        .select({ id: learner.id })
        .from(learner)
        .where(eq(learner.githubId, String(account.id)));
      const owner = { id: row?.id ?? "" };
      const imported = await app.importCourseMap(owner, now, {
        content: fictionalCourseMapContent(),
      });
      if (imported.status !== "imported") throw new Error(imported.status);
      await app.createDefaultJourney(owner, now, {
        courseId: imported.courseId,
      });
      if (xpOf[name] > 0) {
        await completeVideos(app, owner, now, {
          minutes: videosOf(xpOf[name]),
          studyDay: studyDayOf(now),
        });
      }
    }
  });

  afterAll(async () => {
    await server?.stop();
    await github?.stop();
    await connection.close();
  });

  it("shows the current level, Total XP and the XP left for the next level", async () => {
    const html = await homeOf("ivo");

    expect(html).toContain("Júnior I");
    expect(html).toContain("1.250 XP");
    expect(html).toContain("Faltam 1.450 XP para Júnior II");
  });

  it("offers the levels overlay beside the card", async () => {
    expect(await homeOf("ivo")).toContain("Ver níveis");
  });

  it("starts at Estagiário with the first threshold as the target", async () => {
    const html = await homeOf("kai");

    expect(html).toMatch(/Nível[\s\S]*?Estagiário/);
    expect(html).toContain("Faltam 1.200 XP para Júnior I");
  });

  it("shows no next target at the last level", async () => {
    const html = await homeOf("jade");

    expect(html).toContain("Nível máximo alcançado");
    expect(html).not.toContain("Faltam");
  });

  it("announces the level a completion reached, only when the Learner is there", async () => {
    // Position 1 is Júnior I.
    expect(await homeOf("ivo", "/?nivel=1")).toContain(
      "Novo nível alcançado: <strong>Júnior I</strong>",
    );
    expect(await homeOf("ivo", "/?nivel=2")).not.toContain("Novo nível");
    expect(await homeOf("kai", "/?nivel=1")).not.toContain("Novo nível");
    expect(await homeOf("ivo", "/")).not.toContain("Novo nível");
  });
});
