import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createApplication } from "@/server/application/application";
import type { Learner } from "@/server/application/learner";
import { studyDayOf } from "@/server/application/study-day";
import { connectDatabase } from "@/server/db/client";
import { learner as learnerTable } from "@/server/db/schema";
import { Browser } from "./helpers/browser";
import {
  type GitHubAccount,
  type GitHubStandIn,
  startGitHubStandIn,
} from "./helpers/github-stand-in";
import { startServer, type TestServer } from "./helpers/server";
import { signInWithGitHub } from "./helpers/sign-in";
import { completeVideos } from "./helpers/study";

const iris: GitHubAccount = {
  id: 2101,
  login: "iris-rewards",
  name: "Íris Campos",
  email: "iris-rewards@example.com",
};
const jonas: GitHubAccount = {
  id: 2102,
  login: "jonas-rewards",
  name: "Jonas Vaz",
  email: "jonas-rewards@example.com",
};

const NEW_REWARD = "/loja/recompensas/nova";

async function text(browser: Browser, path: string): Promise<string> {
  const html = await (await browser.fetch(path)).text();
  return html.replaceAll("<!-- -->", "");
}

describe("Creating and editing Rewards over HTTP", () => {
  const connection = connectDatabase(inject("databaseUrl"));
  const app = createApplication(connection.db);
  const now = () => new Date();
  let github: GitHubStandIn;
  let server: TestServer;
  let irisBrowser: Browser;
  let jonasBrowser: Browser;
  let irisLearner: Learner;
  let jonasLearner: Learner;

  async function learnerOf(account: GitHubAccount): Promise<Learner> {
    const [row] = await connection.db
      .select({ id: learnerTable.id })
      .from(learnerTable)
      .where(eq(learnerTable.githubId, String(account.id)));
    return { id: row?.id ?? "" };
  }

  async function rewardNamed(learner: Learner, name: string) {
    const store = await app.readStore(learner, now());
    return store.rewards.find((item) => item.name === name);
  }

  const created = {
    name: "Passeio de bicicleta",
    icon: "gift",
    priceXp: "75",
    minStudyMinutes: "20",
  };

  beforeAll(async () => {
    github = await startGitHubStandIn();
    server = await startServer({
      env: (baseUrl) => ({
        ...github.serverEnv,
        DATABASE_URL: inject("databaseUrl"),
        BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
        BETTER_AUTH_URL: baseUrl,
        ALLOWED_GITHUB_IDS: `${iris.id},${jonas.id}`,
      }),
    });
    irisBrowser = new Browser(server.baseUrl);
    jonasBrowser = new Browser(server.baseUrl);
    await signInWithGitHub(irisBrowser, github, iris);
    await signInWithGitHub(jonasBrowser, github, jonas);
    irisLearner = await learnerOf(iris);
    jonasLearner = await learnerOf(jonas);
  });

  afterAll(async () => {
    await server?.stop();
    await github?.stop();
    await connection.close();
  });

  it("offers the icons as a choice and a button to create a Reward in the Store", async () => {
    const store = await text(irisBrowser, "/loja");
    const form = await text(irisBrowser, NEW_REWARD);

    expect(store).toContain('href="/loja/recompensas/nova"');
    expect(store).toContain("Criar recompensa");
    for (const icon of [
      "gift",
      "tv",
      "gamepad",
      "bed",
      "bag",
      "clapperboard",
      "monitor",
    ]) {
      expect(form).toMatch(
        new RegExp(
          `<input[^>]*type="radio"[^>]*name="icon"[^>]*value="${icon}"`,
        ),
      );
    }
  });

  it("creates a Reward with an icon, a price and both locks", async () => {
    const response = await irisBrowser.submitFormWith(
      NEW_REWARD,
      "Criar recompensa",
      { ...created, weekdays: ["6", "0"] },
    );

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "/loja?aviso=recompensa-criada",
    );
    const store = await text(irisBrowser, "/loja?aviso=recompensa-criada");
    expect(store).toContain("Recompensa criada.");
    expect(store).toContain("Passeio de bicicleta");
    expect(store).toContain("Estude 20 min hoje");
    expect(store).toContain("Só sábado e domingo");
    expect(
      await rewardNamed(irisLearner, "Passeio de bicicleta"),
    ).toMatchObject({
      icon: "gift",
      priceXp: 75,
      minStudyMinutesToday: 20,
      allowedWeekdays: [0, 6],
    });
  });

  it("explains a refusal in pt-BR and keeps what was typed", async () => {
    const response = await irisBrowser.submitFormWith(
      NEW_REWARD,
      "Criar recompensa",
      { name: "Rejeitada", icon: "tv", priceXp: "0", minStudyMinutes: "1.5" },
    );
    const html = (await response.text()).replaceAll("<!-- -->", "");

    expect(response.status).toBe(200);
    expect(html).toContain(
      "Informe um preço em XP, número inteiro de 1 a 1.000.000.",
    );
    expect(html).toContain("Informe os minutos como um número inteiro");
    expect(html).toContain('value="Rejeitada"');
    expect(await rewardNamed(irisLearner, "Rejeitada")).toBeUndefined();
  });

  it("refuses an empty name and an unknown icon", async () => {
    const response = await irisBrowser.submitFormWith(
      NEW_REWARD,
      "Criar recompensa",
      { name: "  ", icon: "rocket", priceXp: "10" },
    );
    const html = (await response.text()).replaceAll("<!-- -->", "");

    expect(html).toContain("Dê um nome à recompensa.");
    expect(html).toContain("Escolha um dos ícones.");
  });

  it("edits a starter Reward, and a past Purchase keeps its name and price", async () => {
    const day = studyDayOf(now());
    await completeVideos(app, irisLearner, now(), {
      minutes: [700],
      studyDay: day,
    });
    const delivery = await rewardNamed(irisLearner, "Pedir delivery");
    const bought = await app.purchaseReward(irisLearner, now(), {
      rewardId: delivery?.id ?? "",
    });
    expect(bought.status).toBe("purchased");

    const page = `/loja/recompensas/${delivery?.id}`;
    const response = await irisBrowser.submitFormWith(
      page,
      "Salvar alterações",
      { name: "Pizza", priceXp: "999" },
    );

    expect(response.headers.get("location")).toBe(
      "/loja?aviso=recompensa-salva",
    );
    const store = await text(irisBrowser, "/loja");
    expect(store).toContain("Pizza");
    expect(store).toContain('aria-label="Cancelar compra de Pedir delivery"');
    expect(await rewardNamed(irisLearner, "Pedir delivery")).toBeUndefined();
  });

  it("deletes a starter Reward for good, also after a new sign-in", async () => {
    const cinema = await rewardNamed(irisLearner, "Filme no cinema");

    const response = await irisBrowser.submitFormWith(
      `/loja/recompensas/${cinema?.id}`,
      "Excluir recompensa",
    );

    expect(response.headers.get("location")).toBe(
      "/loja?aviso=recompensa-excluida",
    );
    expect(await text(irisBrowser, "/loja")).not.toContain("Filme no cinema");

    const again = new Browser(server.baseUrl);
    await signInWithGitHub(again, github, iris);
    expect(await text(again, "/loja")).not.toContain("Filme no cinema");
    const later = new Date(now().getTime() + 3 * 24 * 60 * 60 * 1000);
    expect(
      (await app.readStore(irisLearner, later)).rewards.map((r) => r.name),
    ).not.toContain("Filme no cinema");
  });

  it("does not show another Learner's Reward, nor its edit page", async () => {
    const bike = await rewardNamed(irisLearner, "Passeio de bicicleta");

    expect(await text(jonasBrowser, "/loja")).not.toContain(
      "Passeio de bicicleta",
    );
    const page = await jonasBrowser.fetch(`/loja/recompensas/${bike?.id}`);
    const html = await page.text();
    // The page streams, so the status is already 200 when the lookup fails.
    expect(html).toContain("could not be found");
    expect(html).not.toContain("Passeio de bicicleta");
    expect(html).not.toContain("Salvar alterações");
  });

  it("does not let a Learner change or delete another Learner's Reward", async () => {
    const bike = await rewardNamed(irisLearner, "Passeio de bicicleta");
    const own = await rewardNamed(jonasLearner, "Pedir delivery");
    const ownPage = `/loja/recompensas/${own?.id}`;

    const edited = await jonasBrowser.submitFormWith(
      ownPage,
      "Salvar alterações",
      {
        rewardId: bike?.id ?? "",
        name: "Roubada",
      },
    );
    const deleted = await jonasBrowser.submitFormWith(
      ownPage,
      "Excluir recompensa",
      {
        rewardId: bike?.id ?? "",
      },
    );

    for (const response of [edited, deleted]) {
      expect(response.headers.get("location")).toBe(
        "/loja?aviso=recompensa-nao-encontrada",
      );
    }
    expect(
      await rewardNamed(irisLearner, "Passeio de bicicleta"),
    ).toMatchObject({
      id: bike?.id,
      priceXp: 75,
    });
    expect(await rewardNamed(jonasLearner, "Roubada")).toBeUndefined();
    expect(await rewardNamed(jonasLearner, "Pedir delivery")).toBeDefined();
  });

  it("keeps the Reward pages private", async () => {
    const visitor = new Browser(server.baseUrl);

    for (const path of [
      NEW_REWARD,
      `/loja/recompensas/${randomBytes(4).toString("hex")}`,
    ]) {
      const response = await visitor.fetch(path);
      expect(response.status).toBeGreaterThanOrEqual(300);
      expect(response.status).toBeLessThan(400);
      expect(response.headers.get("location")).toContain("/entrar");
    }
  });
});
