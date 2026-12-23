import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createApplication } from "@/server/application/application";
import type { Learner } from "@/server/application/learner";
import { connectDatabase } from "@/server/db/client";
import { learner as learnerTable } from "@/server/db/schema";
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
  id: 1701,
  login: "dora-editing",
  name: "Dora Reis",
  email: "dora-editing@example.com",
};
const enzo: GitHubAccount = {
  id: 1702,
  login: "enzo-editing",
  name: "Enzo Melo",
  email: "enzo-editing@example.com",
};

const COURSE_TITLE = "Curso Fictício de Astronomia de Bolso";
const OLHANDO = "Olhando para o céu";
const FERRAMENTAS = "Ferramentas do observador";
const PRIMEIRA_NOITE = "Primeira noite de observação";
// Enzo's Course is the same map under another identity, so its Modules have
// the same titles as Dora's.
const ENZO_MODULE = OLHANDO;
const ENZO_SECOND_MODULE = FERRAMENTAS;

function mapWithSourceId(sourceId: string, title: string): string {
  const map = JSON.parse(fictionalCourseMapContent());
  map.course.sourceId = sourceId;
  map.course.title = title;
  return JSON.stringify(map);
}

describe("Editing Journeys over HTTP", () => {
  const connection = connectDatabase(inject("databaseUrl"));
  const app = createApplication(connection.db);
  const now = () => new Date();
  let github: GitHubStandIn;
  let server: TestServer;
  let doraBrowser: Browser;
  let enzoBrowser: Browser;
  let doraLearner: Learner;
  let enzoLearner: Learner;
  let courseId = "";
  let keptCourseId = "";
  let journeyId = "";
  let emptyId = "";
  let enzoJourneyId = "";
  let enzoPhaseId = "";
  const modules: Record<string, string> = {};

  async function learnerOf(account: GitHubAccount): Promise<Learner> {
    const [row] = await connection.db
      .select({ id: learnerTable.id })
      .from(learnerTable)
      .where(eq(learnerTable.githubId, String(account.id)));
    return { id: row?.id ?? "" };
  }

  async function doraOutline() {
    const detail = await app.readJourney(doraLearner, now(), { journeyId });
    return detail?.phases.map((phase) => ({
      title: phase.title,
      modules: phase.modules.map((module) => module.title),
    }));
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
    doraLearner = await learnerOf(dora);
    enzoLearner = await learnerOf(enzo);

    const imported = await app.importCourseMap(doraLearner, now(), {
      content: fictionalCourseMapContent(),
    });
    const kept = await app.importCourseMap(doraLearner, now(), {
      content: mapWithSourceId(
        "so-no-catalogo",
        "Curso Fictício Só no Catálogo",
      ),
    });
    if (imported.status !== "imported" || kept.status !== "imported") {
      throw new Error("Import failed");
    }
    courseId = imported.courseId;
    keptCourseId = kept.courseId;
    const outline = await app.readCourse(doraLearner, now(), { courseId });
    for (const module of outline?.sections.flatMap((s) => s.modules) ?? []) {
      modules[module.title] = module.id;
    }

    const created = await app.createDefaultJourney(doraLearner, now(), {
      courseId,
    });
    const empty = await app.createJourney(doraLearner, now(), {
      title: "Jornada vazia",
    });
    if (created.status !== "created" || empty.status !== "created") {
      throw new Error("Journeys not created");
    }
    journeyId = created.journeyId;
    emptyId = empty.journeyId;

    const enzoImport = await app.importCourseMap(enzoLearner, now(), {
      content: mapWithSourceId("do-enzo", "Curso Fictício do Enzo"),
    });
    if (enzoImport.status !== "imported") throw new Error("Import failed");
    const enzoJourney = await app.createJourney(enzoLearner, now(), {
      title: "Jornada do Enzo",
    });
    if (enzoJourney.status !== "created") throw new Error("Not created");
    enzoJourneyId = enzoJourney.journeyId;
    await app.createPhase(enzoLearner, now(), {
      journeyId: enzoJourneyId,
      title: "Fase do Enzo",
    });
    enzoPhaseId =
      (await app.readJourney(enzoLearner, now(), { journeyId: enzoJourneyId }))
        ?.phases[0]?.id ?? "";
    const enzoCourse = await app.readCourse(enzoLearner, now(), {
      courseId: enzoImport.courseId,
    });
    const enzoFirstModule = enzoCourse?.sections
      .flatMap((section) => section.modules)
      .find((module) => module.title === ENZO_MODULE);
    await app.addModule(enzoLearner, now(), {
      journeyId: enzoJourneyId,
      phaseId: enzoPhaseId,
      moduleId: enzoFirstModule?.id ?? "",
    });
    await app.createPhase(enzoLearner, now(), {
      journeyId: enzoJourneyId,
      title: "Segunda fase do Enzo",
    });
    await app.createJourney(enzoLearner, now(), { title: "Segunda do Enzo" });
  });

  afterAll(async () => {
    await server?.stop();
    await github?.stop();
    await connection.close();
  });

  describe("the Learner's own Journeys", () => {
    it("lists the Journeys with the active one marked", async () => {
      const response = await doraBrowser.fetch("/jornadas");
      const html = await response.text();

      expect(response.status).toBe(200);
      expect(html).toContain(COURSE_TITLE);
      expect(html).toContain("Jornada vazia");
      expect(html).toContain("Jornada ativa");
      expect(html).toContain('aria-label="Ativar a jornada “Jornada vazia”"');
      expect(html).not.toContain('aria-label="Ativar a jornada “Curso');
      expect(html).toContain("2 fases · 3 módulos · 7 aulas");
    });

    it("links to the screen from the home page", async () => {
      const html = await (await doraBrowser.fetch("/")).text();

      expect(html).toMatch(/href="\/jornadas"[^>]*>Gerenciar jornadas/);
    });

    it("offers move buttons with names that say what they move", async () => {
      const html = await (
        await doraBrowser.fetch(`/jornadas/${journeyId}`)
      ).text();

      expect(html).toContain(`aria-label="Mover “${OLHANDO}” para baixo"`);
      expect(html).toContain(`aria-label="Mover “${FERRAMENTAS}” para cima"`);
      expect(html).toContain(
        'aria-label="Mover “Fase 1, Fundamentos” para baixo"',
      );
      expect(html).toContain('aria-label="Mover “Fase 2, Prática” para cima"');
      // The first Module cannot go up and the last cannot go down.
      expect(html).toMatch(
        new RegExp(
          `<button[^>]*disabled[^>]*aria-label="Mover “${OLHANDO}” para cima"`,
        ),
      );
    });

    it("renames the Journey from its form", async () => {
      const page = `/jornadas/${journeyId}`;

      const response = await doraBrowser.submitFormWith(page, "Salvar nome", {
        title: "  Astronomia, meu jeito ",
      });

      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toContain("aviso=nome-salvo");
      const html = await (
        await doraBrowser.fetch(response.headers.get("location") ?? "")
      ).text();
      expect(html).toContain("Nome da jornada salvo.");
      expect(html).toContain("Astronomia, meu jeito");
    });

    it("refuses a blank title and says why", async () => {
      const response = await doraBrowser.submitFormWith(
        `/jornadas/${journeyId}`,
        "Salvar nome",
        { title: "   " },
      );

      expect(response.headers.get("location")).toContain(
        "aviso=titulo-invalido",
      );
      const html = await (
        await doraBrowser.fetch(response.headers.get("location") ?? "")
      ).text();
      expect(html).toContain("Escolha um nome com até 200 caracteres.");
      expect(html).toContain("Astronomia, meu jeito");
    });

    it("creates, renames, moves and deletes Phases", async () => {
      const page = `/jornadas/${journeyId}`;

      await doraBrowser.submitFormWith(page, "Criar fase", { title: "Extra" });
      await doraBrowser.submitFormWith(page, "Salvar nome da fase", {
        title: "Extra renomeada",
        phaseId:
          (await app.readJourney(doraLearner, now(), { journeyId }))?.phases[2]
            ?.id ?? "",
      });
      expect((await doraOutline())?.map((p) => p.title)).toEqual([
        "Fundamentos",
        "Prática",
        "Extra renomeada",
      ]);

      await doraBrowser.submitFormWith(
        page,
        "Mover “Fase 3, Extra renomeada” para cima",
        { toIndex: "1" },
      );
      expect((await doraOutline())?.map((p) => p.title)).toEqual([
        "Fundamentos",
        "Extra renomeada",
        "Prática",
      ]);

      const deleted = await doraBrowser.submitFormWith(
        page,
        "Confirmar: excluir a fase “Extra renomeada”",
      );
      expect(deleted.headers.get("location")).toContain("aviso=fase-excluida");
      expect((await doraOutline())?.map((p) => p.title)).toEqual([
        "Fundamentos",
        "Prática",
      ]);
    });

    it("moves a Module within its Phase and to another Phase", async () => {
      const page = `/jornadas/${journeyId}`;

      await doraBrowser.submitFormWith(page, `Mover “${OLHANDO}” para baixo`, {
        toIndex: "1",
      });
      expect((await doraOutline())?.[0]?.modules).toEqual([
        FERRAMENTAS,
        OLHANDO,
      ]);

      const practice = (
        await app.readJourney(doraLearner, now(), { journeyId })
      )?.phases[1]?.id;
      await doraBrowser.submitFormWith(
        page,
        `Mover “${OLHANDO}” para a fase escolhida`,
        { toPhaseId: practice ?? "" },
      );
      expect(await doraOutline()).toEqual([
        { title: "Fundamentos", modules: [FERRAMENTAS] },
        { title: "Prática", modules: [PRIMEIRA_NOITE, OLHANDO] },
      ]);
    });

    it("removes a Module and adds it back from the picker", async () => {
      const page = `/jornadas/${journeyId}`;
      const removed = await doraBrowser.submitFormWith(
        page,
        `Remover “${FERRAMENTAS}” da jornada`,
      );
      expect(removed.headers.get("location")).toContain(
        "aviso=modulo-removido",
      );
      expect((await doraOutline())?.[0]?.modules).toEqual([]);

      const phaseId = (await app.readJourney(doraLearner, now(), { journeyId }))
        ?.phases[0]?.id;
      const picker = `/jornadas/${journeyId}/fases/${phaseId}/adicionar?curso=${courseId}`;
      const html = await (await doraBrowser.fetch(picker)).text();
      expect(html).toContain("Curso Fictício Só no Catálogo");
      expect(html).toContain(`Já está na fase “Prática”`);

      const added = await doraBrowser.submitFormWith(
        picker,
        `Adicionar “${FERRAMENTAS}” à fase “Fundamentos”`,
      );
      expect(added.headers.get("location")).toContain(
        "aviso=modulo-adicionado",
      );
      expect(added.headers.get("location")).toContain(`curso=${courseId}`);
      expect((await doraOutline())?.[0]?.modules).toEqual([FERRAMENTAS]);

      // The same Module again, through a form built by hand.
      const keptPicker = `/jornadas/${journeyId}/fases/${phaseId}/adicionar?curso=${keptCourseId}`;
      const again = await doraBrowser.submitFormWith(
        keptPicker,
        `Adicionar “${OLHANDO}” à fase “Fundamentos”`,
        { moduleId: modules[FERRAMENTAS] ?? "" },
      );
      expect(again.headers.get("location")).toContain(
        "aviso=modulo-ja-na-jornada",
      );
      expect((await doraOutline())?.[0]?.modules).toEqual([FERRAMENTAS]);
    });

    it("starts a Journey from a Course kept only in the Catalog", async () => {
      const page = `/catalogo/cursos/${keptCourseId}`;
      const before = await app.listJourneys(doraLearner, now());
      expect(before.map((j) => j.title)).not.toContain(
        "Curso Fictício Só no Catálogo",
      );

      const response = await doraBrowser.submitFormWith(
        page,
        "Criar jornada com este curso",
      );

      expect(response.status).toBe(303);
      const after = await app.listJourneys(doraLearner, now());
      const created = after.find(
        (j) => j.title === "Curso Fictício Só no Catálogo",
      );
      expect(created).toMatchObject({ active: false, phases: 2, modules: 3 });
      expect(response.headers.get("location")).toContain(
        `/jornadas/${created?.id}`,
      );
      expect(response.headers.get("location")).toContain(
        "aviso=jornada-criada-inativa",
      );
      const html = await (
        await doraBrowser.fetch(response.headers.get("location") ?? "")
      ).text();
      expect(html).toContain("A sua jornada ativa continua a mesma");
    });

    it("activates a Journey and, when the active one is deleted, says which took its place", async () => {
      const activated = await doraBrowser.submitFormWith(
        "/jornadas",
        "Ativar a jornada “Jornada vazia”",
      );
      expect(activated.headers.get("location")).toContain(
        "aviso=jornada-ativada",
      );
      const list = await (
        await doraBrowser.fetch(activated.headers.get("location") ?? "")
      ).text();
      expect(list).toContain("“Jornada vazia” agora é a sua jornada ativa.");
      expect((await app.readActiveJourney(doraLearner, now()))?.id).toBe(
        emptyId,
      );

      const deleted = await doraBrowser.submitFormWith(
        `/jornadas/${emptyId}`,
        "Confirmar: excluir a jornada",
      );
      expect(deleted.headers.get("location")).toContain(
        "aviso=jornada-excluida-ativada",
      );
      const afterDelete = await (
        await doraBrowser.fetch(deleted.headers.get("location") ?? "")
      ).text();
      expect(afterDelete).toMatch(
        /Jornada excluída\. “[^”]+” é agora a sua jornada ativa\./,
      );
      const active = await app.readActiveJourney(doraLearner, now());
      expect(active).not.toBeNull();
      expect(active?.id).not.toBe(emptyId);
    });

    it("creates an empty Journey", async () => {
      const response = await doraBrowser.submitFormWith(
        "/jornadas",
        "Criar jornada",
        {
          title: "Rumo ao back-end",
        },
      );

      expect(response.status).toBe(303);
      const created = (await app.listJourneys(doraLearner, now())).find(
        (j) => j.title === "Rumo ao back-end",
      );
      expect(response.headers.get("location")).toContain(
        `/jornadas/${created?.id}`,
      );
    });
  });

  describe("another Learner", () => {
    async function doraIds() {
      const detail = await app.readJourney(doraLearner, now(), { journeyId });
      const inactive = (await app.listJourneys(doraLearner, now())).find(
        (item) => !item.active,
      );
      return {
        phaseId: detail?.phases[0]?.id ?? "",
        moduleId: detail?.phases[1]?.modules[0]?.id ?? "",
        inactiveId: inactive?.id ?? "",
      };
    }

    async function snapshotOfDora() {
      return {
        journeys: await app.listJourneys(doraLearner, now()),
        outline: await doraOutline(),
        active: (await app.readActiveJourney(doraLearner, now()))?.id,
      };
    }

    it("sees none of Dora's Journeys, Phases or Modules", async () => {
      const { phaseId } = await doraIds();
      const list = await (await enzoBrowser.fetch("/jornadas")).text();
      const editor = await (
        await enzoBrowser.fetch(`/jornadas/${journeyId}`)
      ).text();
      const picker = await (
        await enzoBrowser.fetch(
          `/jornadas/${journeyId}/fases/${phaseId}/adicionar`,
        )
      ).text();

      expect(list).toContain("Jornada do Enzo");
      for (const html of [list, editor, picker]) {
        expect(html).not.toContain("Astronomia, meu jeito");
        expect(html).not.toContain(PRIMEIRA_NOITE);
        expect(html).not.toContain(COURSE_TITLE);
      }
      expect(editor).not.toContain("Jornada do Enzo");
    });

    it("cannot change Dora's Journeys, Phases or Modules with forms built by hand", async () => {
      const before = await snapshotOfDora();
      const dora = await doraIds();
      const own = `/jornadas/${enzoJourneyId}`;
      const ownPicker = `${own}/fases/${enzoPhaseId}/adicionar`;
      const aim = { journeyId };

      const attempts = [
        await enzoBrowser.submitFormWith(own, "Salvar nome", {
          ...aim,
          title: "Roubada",
        }),
        await enzoBrowser.submitFormWith(own, "Criar fase", {
          ...aim,
          title: "Intrusa",
        }),
        await enzoBrowser.submitFormWith(own, "Salvar nome da fase", {
          ...aim,
          phaseId: dora.phaseId,
          title: "Intrusa",
        }),
        await enzoBrowser.submitFormWith(
          own,
          "Mover “Fase 1, Fase do Enzo” para baixo",
          { ...aim, phaseId: dora.phaseId, toIndex: "1" },
        ),
        await enzoBrowser.submitFormWith(
          own,
          "Confirmar: excluir a fase “Fase do Enzo”",
          { ...aim, phaseId: dora.phaseId },
        ),
        await enzoBrowser.submitFormWith(
          own,
          `Mover “${ENZO_MODULE}” para a fase escolhida`,
          { ...aim, moduleId: dora.moduleId, toPhaseId: dora.phaseId },
        ),
        await enzoBrowser.submitFormWith(
          own,
          `Remover “${ENZO_MODULE}” da jornada`,
          { ...aim, moduleId: dora.moduleId },
        ),
        await enzoBrowser.submitFormWith(
          ownPicker,
          `Adicionar “${ENZO_SECOND_MODULE}” à fase “Fase do Enzo”`,
          { ...aim, phaseId: dora.phaseId, moduleId: dora.moduleId },
        ),
        await enzoBrowser.submitFormWith(
          "/jornadas",
          "Ativar a jornada “Segunda do Enzo”",
          { journeyId: dora.inactiveId },
        ),
        await enzoBrowser.submitFormWith(
          own,
          "Confirmar: excluir a jornada",
          aim,
        ),
      ];

      for (const response of attempts) {
        expect(response.status).toBe(303);
        expect(response.headers.get("location")).toContain(
          "aviso=nao-encontrada",
        );
      }
      expect(await snapshotOfDora()).toEqual(before);
      const enzoJourney = await app.readJourney(enzoLearner, now(), {
        journeyId: enzoJourneyId,
      });
      expect(enzoJourney?.title).toBe("Jornada do Enzo");
      expect(enzoJourney?.phases.map((phase) => phase.title)).toEqual([
        "Fase do Enzo",
        "Segunda fase do Enzo",
      ]);
      expect(enzoJourney?.phases[0]?.modules.map((m) => m.title)).toEqual([
        ENZO_MODULE,
      ]);
      expect((await app.readActiveJourney(enzoLearner, now()))?.id).toBe(
        enzoJourneyId,
      );
    });

    it("cannot put one of Dora's Modules into his own Journey", async () => {
      const picker = `/jornadas/${enzoJourneyId}/fases/${enzoPhaseId}/adicionar`;
      const dora = await doraIds();

      const response = await enzoBrowser.submitFormWith(
        picker,
        `Adicionar “${ENZO_SECOND_MODULE}” à fase “Fase do Enzo”`,
        { moduleId: dora.moduleId },
      );

      expect(response.headers.get("location")).toContain(
        "aviso=modulo-nao-encontrado",
      );
      const own = await app.readJourney(enzoLearner, now(), {
        journeyId: enzoJourneyId,
      });
      expect(own?.phases[0]?.modules.map((m) => m.title)).toEqual([
        ENZO_MODULE,
      ]);
    });
  });

  describe("without a session", () => {
    it("sends a visitor from every Journey route to the sign-in page", async () => {
      const visitor = new Browser(server.baseUrl);

      for (const path of [
        "/jornadas",
        `/jornadas/${journeyId}`,
        `/jornadas/${journeyId}/fases/${enzoPhaseId}/adicionar`,
      ]) {
        const response = await visitor.fetch(path);
        expect(response.status).toBeGreaterThanOrEqual(300);
        expect(response.status).toBeLessThan(400);
        expect(response.headers.get("location")).toContain("/entrar");
      }
    });
  });
});
