"use server";

import { redirect } from "next/navigation";

import { isCatalogId } from "@/server/application/catalog-ids";
import { requireSignedIn } from "@/server/auth/session";

import { NOTICE_PARAM } from "../jornadas/_components/notices";

// Plain form actions, so they work before the page's JavaScript loads. Each
// checks the session, runs one operation and goes back with a notice code.

const CATALOG_PATH = "/catalogo";

function courseId(formData: FormData): string {
  const value = formData.get("courseId");
  return typeof value === "string" ? value : "";
}

function to(path: string, notice: string): never {
  redirect(`${path}?${new URLSearchParams({ [NOTICE_PARAM]: notice })}`);
}

function coursePath(id: string): string {
  return isCatalogId(id) ? `${CATALOG_PATH}/cursos/${id}` : CATALOG_PATH;
}

export async function archiveCourse(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const id = courseId(formData);
  const result = await application.archiveCourse(learner, new Date(), {
    courseId: id,
  });
  if (result.status === "course_not_found")
    to(CATALOG_PATH, "curso-nao-encontrado");
  to(CATALOG_PATH, "curso-arquivado");
}

export async function restoreCourse(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const id = courseId(formData);
  const result = await application.restoreCourse(learner, new Date(), {
    courseId: id,
  });
  if (result.status === "course_not_found")
    to(CATALOG_PATH, "curso-nao-encontrado");
  to(coursePath(id), "curso-restaurado");
}

export async function deleteCourse(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  const id = courseId(formData);
  const result = await application.deleteCourse(learner, new Date(), {
    courseId: id,
  });
  if (result.status === "course_not_found")
    to(CATALOG_PATH, "curso-nao-encontrado");
  if (result.status === "has_completions") {
    to(coursePath(id), "curso-com-conclusoes");
  }
  to(CATALOG_PATH, "curso-excluido");
}
