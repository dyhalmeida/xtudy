import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createApplication } from "@/server/application/application";
import { studyDayOf } from "@/server/application/study-day";
import { connectDatabase } from "@/server/db/client";
import { learner } from "@/server/db/schema";
import { Browser } from "./helpers/browser";
import {
  type GitHubAccount,
  type GitHubStandIn,
  startGitHubStandIn,
} from "./helpers/github-stand-in";
import { startServer, type TestServer } from "./helpers/server";
import { signInWithGitHub } from "./helpers/sign-in";
import { completeVideos } from "./helpers/study";

const gabi: GitHubAccount = {
  id: 4201,
  login: "gabi-lopes",
  name: "Gabi Lopes",
  email: "gabi@example.com",
};
const hugo: GitHubAccount = {
  id: 4202,
  login: "hugo-prado",
  name: "Hugo Prado",
  email: "hugo@example.com",
};

async function storeTextOf(browser: Browser): Promise<string> {
  const html = await (await browser.fetch("/loja")).text();
  return html.replaceAll("<!-- -->", "");
}

describe("Store page", () => {
  const connection = connectDatabase(inject("databaseUrl"));
  const app = createApplication(connection.db);
  let github: GitHubStandIn;
  let server: TestServer;
  let gabiBrowser: Browser;
  let hugoBrowser: Browser;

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
        ALLOWED_GITHUB_IDS: `${gabi.id},${hugo.id}`,
      }),
    });
    gabiBrowser = new Browser(server.baseUrl);
    hugoBrowser = new Browser(server.baseUrl);
    await signInWithGitHub(gabiBrowser, github, gabi);
    await signInWithGitHub(hugoBrowser, github, hugo);

    // Buying goes through a client-side Server Action call, so Gabi studies
    // and buys through the application layer instead.
    const gabiLearner = await learnerOf(gabi);
    const now = new Date();
    await completeVideos(app, gabiLearner, now, {
      minutes: [700],
      studyDay: studyDayOf(now),
    });
    const store = await app.readStore(gabiLearner, now);
    const delivery = store.rewards.find(
      (item) => item.name === "Pedir delivery",
    );
    const bought = await app.purchaseReward(gabiLearner, now, {
      rewardId: delivery?.id ?? "",
    });
    if (bought.status !== "purchased") throw new Error(bought.status);
  });

  afterAll(async () => {
    await server?.stop();
    await github?.stop();
    await connection.close();
  });

  it("shows the starter Rewards, their locks and the progress towards each", async () => {
    const html = await storeTextOf(hugoBrowser);

    for (const name of [
      "Um episódio de anime",
      "Uma hora de videogame",
      "Dormir até mais tarde",
      "Pedir delivery",
      "Filme no cinema",
      "Upgrade do PC",
    ]) {
      expect(html).toContain(name);
    }
    expect(html).toContain("Estude 30 min hoje (faltam 30 min)");
    expect(html).toContain("Só sábado e domingo");
    expect(html).toContain("Faltam 12.000 XP");
    expect(html).toContain("Nenhuma compra ainda.");
  });

  it("offers Rest Days with the stock and a day to schedule from today on", async () => {
    const html = await storeTextOf(hugoBrowser);
    const today = studyDayOf(new Date());

    expect(html).toContain("Dia de descanso");
    expect(html).toMatch(/0 de 2[\s\S]*?no estoque/);
    expect(html).toMatch(new RegExp(`type="date"[^>]*min="${today}"`));
  });

  it("shows the XP Balance after Purchases, with Total XP untouched, and the history", async () => {
    const html = await storeTextOf(gabiBrowser);

    expect(html).toMatch(/Saldo[\s\S]*?220 XP/);
    expect(html).toMatch(/XP total[\s\S]*?700/);
    expect(html).toContain("Estude 30 min hoje");
    expect(html).not.toContain("faltam 30 min");
    expect(html).toContain('aria-label="Cancelar compra de Pedir delivery"');
  });

  it("links to the Store from the navigation, marked as the current area", async () => {
    const html = await storeTextOf(hugoBrowser);
    const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0];

    expect(nav).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/loja"/);
  });

  it("shows another Learner none of the Purchases", async () => {
    const html = await storeTextOf(hugoBrowser);

    expect(html).not.toContain("Cancelar compra de Pedir delivery");
  });
});
