"use server";

import type { ICourseMapProblem } from "@/lib/course-map/describe-issues";
import type { CourseMapRefusal } from "@/server/application/course-map-input";
import type { CourseMapImportResult } from "@/server/application/import-course-map";
import type { CourseMapPreviewResult } from "@/server/application/preview-course-map";
import { requireSignedIn } from "@/server/auth/session";

import type { TCourseMapPreviewData } from "../_components/course-map-preview";
import {
  COURSE_MAP_FIELD,
  LISTED_PROBLEMS,
  LISTED_VIDEOS_WITHOUT_DURATION,
  MAX_COURSE_MAP_BYTES,
} from "./course-map-file";

type TFileRefusal = { status: "too_big" } | { status: "unreadable" };

/** A refusal as sent to the browser, with the problems cut to what it lists. */
export type TCourseMapRefusal =
  | TFileRefusal
  | Exclude<CourseMapRefusal, { status: "invalid" }>
  | { status: "invalid"; problems: ICourseMapProblem[]; problemCount: number };

export type TPreviewResponse =
  { status: "ready"; preview: TCourseMapPreviewData } | TCourseMapRefusal;

export type TImportResponse =
  { status: "imported"; courseId: string } | TCourseMapRefusal;

export type TStartJourneyResponse =
  /** `active` is false when the Learner already had an Active Journey. */
  { status: "started"; active: boolean } | { status: "course_not_found" };

/** Creates the default Journey of a Course the Learner just imported. */
export async function startJourneyFromCourse(
  courseId: string,
): Promise<TStartJourneyResponse> {
  const { learner, application } = await requireSignedIn();
  const result = await application.createDefaultJourney(learner, new Date(), {
    courseId,
  });
  return result.status === "created"
    ? { status: "started", active: result.active }
    : { status: "course_not_found" };
}

/** Previews an uploaded Course Map. Saves nothing. */
export async function previewCourseMapFile(
  formData: FormData,
): Promise<TPreviewResponse> {
  const { learner, application } = await requireSignedIn();
  const file = await readCourseMapFile(formData);
  if (file.status !== "read") return file;
  const result = await application.previewCourseMap(learner, new Date(), {
    content: file.content,
  });
  return result.status === "ready"
    ? { status: "ready", preview: trimPreview(result) }
    : trimRefusal(result);
}

/** Imports an uploaded Course Map, validating it again on the server. */
export async function importCourseMapFile(
  formData: FormData,
): Promise<TImportResponse> {
  const { learner, application } = await requireSignedIn();
  const file = await readCourseMapFile(formData);
  if (file.status !== "read") return file;
  const result: CourseMapImportResult = await application.importCourseMap(
    learner,
    new Date(),
    { content: file.content },
  );
  return result.status === "imported" ? result : trimRefusal(result);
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

// A broken map with thousands of Lessons can have thousands of problems, and a
// large Course thousands of undated videos. Only what the screen lists crosses
// to the browser, with the full counts beside it.

function trimPreview(
  result: Extract<CourseMapPreviewResult, { status: "ready" }>,
): TCourseMapPreviewData {
  const { videosWithoutDuration } = result.preview;
  return {
    ...result.preview,
    videosWithoutDuration: videosWithoutDuration.slice(
      0,
      LISTED_VIDEOS_WITHOUT_DURATION,
    ),
    videosWithoutDurationCount: videosWithoutDuration.length,
  };
}

function trimRefusal(refusal: CourseMapRefusal): TCourseMapRefusal {
  if (refusal.status !== "invalid") return refusal;
  return {
    status: "invalid",
    problems: refusal.problems.slice(0, LISTED_PROBLEMS),
    problemCount: refusal.problems.length,
  };
}
