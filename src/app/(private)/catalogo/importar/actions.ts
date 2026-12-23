"use server";

import type { CourseMapImportResult } from "@/server/application/import-course-map";
import type { CourseMapPreviewResult } from "@/server/application/preview-course-map";
import { requireSignedIn } from "@/server/auth/session";

import { COURSE_MAP_FIELD, MAX_COURSE_MAP_BYTES } from "./course-map-file";

type TFileRefusal = { status: "too_big" } | { status: "unreadable" };

/** Previews an uploaded Course Map. Saves nothing. */
export async function previewCourseMapFile(
  formData: FormData,
): Promise<CourseMapPreviewResult | TFileRefusal> {
  const { learner, application } = await requireSignedIn();
  const file = await readCourseMapFile(formData);
  if (file.status !== "read") return file;
  return application.previewCourseMap(learner, new Date(), {
    content: file.content,
  });
}

/** Imports an uploaded Course Map, validating it again on the server. */
export async function importCourseMapFile(
  formData: FormData,
): Promise<CourseMapImportResult | TFileRefusal> {
  const { learner, application } = await requireSignedIn();
  const file = await readCourseMapFile(formData);
  if (file.status !== "read") return file;
  return application.importCourseMap(learner, new Date(), {
    content: file.content,
  });
}

// The file travels as multipart data rather than as a string argument, which
// the action protocol would JSON-escape and so inflate.
async function readCourseMapFile(
  formData: FormData,
): Promise<TFileRefusal | { status: "read"; content: string }> {
  const file = formData.get(COURSE_MAP_FIELD);
  if (!(file instanceof File)) return { status: "unreadable" };
  if (file.size > MAX_COURSE_MAP_BYTES) return { status: "too_big" };
  return { status: "read", content: await file.text() };
}
