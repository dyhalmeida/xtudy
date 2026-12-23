"use server";

import type { CourseMapImportResult } from "@/server/application/import-course-map";
import type { CourseMapPreviewResult } from "@/server/application/preview-course-map";
import { requireSignedIn } from "@/server/auth/session";

/** Previews an uploaded Course Map. Saves nothing. */
export async function previewCourseMapFile(
  content: string,
): Promise<CourseMapPreviewResult> {
  const { learner, application } = await requireSignedIn();
  if (typeof content !== "string") return { status: "unreadable" };
  return application.previewCourseMap(learner, new Date(), { content });
}

/** Imports an uploaded Course Map, validating it again on the server. */
export async function importCourseMapFile(
  content: string,
): Promise<CourseMapImportResult> {
  const { learner, application } = await requireSignedIn();
  if (typeof content !== "string") return { status: "unreadable" };
  return application.importCourseMap(learner, new Date(), { content });
}
