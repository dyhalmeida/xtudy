"use server";

import { redirect } from "next/navigation";

import { isCatalogId } from "@/server/application/catalog-ids";
import { requireSignedIn } from "@/server/auth/session";

import { NOTICE_JOURNEY_PARAM, NOTICE_PARAM } from "./_components/notices";
import { parsePosition } from "./_components/position";

// Every action here runs from a plain form, so it works before the page's
// JavaScript loads. Each one checks the session itself, runs one application
// operation and sends the browser back with a code for the message to show.

const JOURNEYS_PATH = "/jornadas";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function to(
  path: string,
  notice: string,
  params: Record<string, string> = {},
): never {
  const query = new URLSearchParams({ ...params, [NOTICE_PARAM]: notice });
  redirect(`${path}?${query}`);
}

function journeyPath(journeyId: string): string {
  return isCatalogId(journeyId)
    ? `${JOURNEYS_PATH}/${journeyId}`
    : JOURNEYS_PATH;
}

/** Sends the browser to the editor of a Journey, or to the list when it is gone. */
function backToJourney(
  journeyId: string,
  notice: string,
  params?: Record<string, string>,
): never {
  return to(journeyPath(journeyId), notice, params);
}

export async function createJourney(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const result = await application.createJourney(learner, new Date(), {
    title: text(formData, "title"),
  });
  if (result.status === "invalid_title") to(JOURNEYS_PATH, "titulo-invalido");
  backToJourney(
    result.journeyId,
    result.active ? "jornada-criada" : "jornada-criada-inativa",
  );
}

/** Creates the default Journey of a Course kept in the Catalog. */
export async function createJourneyFromCourse(
  formData: FormData,
): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const courseId = text(formData, "courseId");
  const result = await application.createDefaultJourney(learner, new Date(), {
    courseId,
  });
  if (result.status === "course_not_found") {
    to(JOURNEYS_PATH, "curso-nao-encontrado");
  }
  backToJourney(
    result.journeyId,
    result.active ? "jornada-criada" : "jornada-criada-inativa",
  );
}

export async function renameJourney(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const result = await application.renameJourney(learner, new Date(), {
    journeyId,
    title: text(formData, "title"),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  backToJourney(
    journeyId,
    result.status === "renamed" ? "nome-salvo" : "titulo-invalido",
  );
}

/** Activates a Journey and returns to the screen that asked, "lista" or the editor. */
export async function activateJourney(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const result = await application.activateJourney(learner, new Date(), {
    journeyId,
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  const path =
    text(formData, "from") === "lista" ? JOURNEYS_PATH : journeyPath(journeyId);
  to(path, "jornada-ativada", { [NOTICE_JOURNEY_PARAM]: journeyId });
}

export async function deleteJourney(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const result = await application.deleteJourney(learner, new Date(), {
    journeyId: text(formData, "journeyId"),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  if (result.activated) {
    to(JOURNEYS_PATH, "jornada-excluida-ativada", {
      [NOTICE_JOURNEY_PARAM]: result.activated.id,
    });
  }
  const remaining = await application.listJourneys(learner, new Date());
  to(
    JOURNEYS_PATH,
    remaining.length === 0 ? "jornada-excluida-sem-outras" : "jornada-excluida",
  );
}

export async function createPhase(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const result = await application.createPhase(learner, new Date(), {
    journeyId,
    title: text(formData, "title"),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  backToJourney(
    journeyId,
    result.status === "created" ? "fase-criada" : "titulo-invalido",
  );
}

export async function renamePhase(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const result = await application.renamePhase(learner, new Date(), {
    journeyId,
    phaseId: text(formData, "phaseId"),
    title: text(formData, "title"),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  backToJourney(
    journeyId,
    result.status === "renamed" ? "fase-renomeada" : "titulo-invalido",
  );
}

export async function movePhase(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const result = await application.movePhase(learner, new Date(), {
    journeyId,
    phaseId: text(formData, "phaseId"),
    toIndex: parsePosition(text(formData, "toIndex")),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  if (result.status === "invalid_position") {
    backToJourney(journeyId, "posicao-invalida");
  }
  redirect(journeyPath(journeyId));
}

export async function deletePhase(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const result = await application.deletePhase(learner, new Date(), {
    journeyId,
    phaseId: text(formData, "phaseId"),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  backToJourney(journeyId, "fase-excluida");
}

/** Adds a Module from the picker and returns to it, to add the next one. */
export async function addModule(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const phaseId = text(formData, "phaseId");
  const result = await application.addModule(learner, new Date(), {
    journeyId,
    phaseId,
    moduleId: text(formData, "moduleId"),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");

  const courseId = text(formData, "courseId");
  const picker = `${journeyPath(journeyId)}/fases/${phaseId}/adicionar`;
  const params: Record<string, string> = isCatalogId(courseId)
    ? { curso: courseId }
    : {};
  to(
    picker,
    {
      added: "modulo-adicionado",
      already_in_journey: "modulo-ja-na-jornada",
      module_not_found: "modulo-nao-encontrado",
    }[result.status] ?? "modulo-nao-encontrado",
    params,
  );
}

export async function moveModule(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const result = await application.moveModule(learner, new Date(), {
    journeyId,
    moduleId: text(formData, "moduleId"),
    toPhaseId: text(formData, "toPhaseId"),
    toIndex: parsePosition(text(formData, "toIndex")),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  if (result.status === "invalid_position") {
    backToJourney(journeyId, "posicao-invalida");
  }
  redirect(journeyPath(journeyId));
}

export async function removeModule(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const journeyId = text(formData, "journeyId");
  const result = await application.removeModule(learner, new Date(), {
    journeyId,
    moduleId: text(formData, "moduleId"),
  });
  if (result.status === "not_found") to(JOURNEYS_PATH, "nao-encontrada");
  backToJourney(journeyId, "modulo-removido");
}
