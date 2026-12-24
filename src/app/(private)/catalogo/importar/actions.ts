"use server";

import type { ICourseMapProblem } from "@/lib/course-map/describe-issues";
import type { CourseMapRefusal } from "@/server/application/course-map-input";
import type { CourseMapImportResult } from "@/server/application/import-course-map";
import type { CourseChanges } from "@/server/application/plan-course-update";
import type {
  CourseMapPreviewResult,
  CourseUpdatePreview,
} from "@/server/application/preview-course-map";
import { requireSignedIn } from "@/server/auth/session";

import type { TCourseChangesData } from "../_components/course-changes-preview";
import type { TCourseMapPreviewData } from "../_components/course-map-preview";
import { groupCourseChanges } from "../_components/group-course-changes";
import {
  COURSE_MAP_FIELD,
  LISTED_CHANGES,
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
  | { status: "ready"; preview: TCourseMapPreviewData }
  /** The Course is already in the Catalog: this is what a re-import changes. */
  | { status: "update_ready"; update: TCourseChangesData }
  | TCourseMapRefusal;

export type TImportResponse =
  | { status: "imported"; courseId: string }
  /** The Catalog changed since the preview: nothing was saved. */
  | { status: "preview_outdated" }
  | {
      status: "updated";
      update: TCourseChangesData;
      /** Modules the re-import added, which no Journey holds yet. */
      newModules: { id: string; title: string }[];
    }
  | TCourseMapRefusal;

export type TAddNewModulesResponse =
  | { status: "added" }
  | { status: "no_active_journey" }
  | { status: "nothing_to_add" };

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

/**
 * Offers the Modules a re-import added to the Active Journey, in a new Phase
 * at its end. Nothing else in the Journey changes.
 */
export async function addNewModulesToJourney(
  courseId: string,
  moduleIds: string[],
): Promise<TAddNewModulesResponse> {
  const { learner, application } = await requireSignedIn();
  const result = await application.addModulesToActiveJourney(
    learner,
    new Date(),
    { courseId, moduleIds },
  );
  return { status: result.status };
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
  if (result.status === "ready") {
    return { status: "ready", preview: trimPreview(result) };
  }
  if (result.status === "update_ready") {
    return { status: "update_ready", update: trimChanges(result.update) };
  }
  return trimRefusal(result);
}

/**
 * Imports an uploaded Course Map, validating it again on the server. A
 * Course already in the Catalog is re-imported. `previewed` says which of the
 * two the Learner reviewed, so the other is never applied unseen.
 */
export async function importCourseMapFile(
  formData: FormData,
  previewed: "new_course" | "update",
  fingerprint?: string,
): Promise<TImportResponse> {
  const { learner, application } = await requireSignedIn();
  const file = await readCourseMapFile(formData);
  if (file.status !== "read") return file;
  const result: CourseMapImportResult = await application.importCourseMap(
    learner,
    new Date(),
    { content: file.content, previewed, fingerprint },
  );
  if (result.status === "imported" || result.status === "preview_outdated") {
    return result;
  }
  if (result.status === "updated") {
    return {
      status: "updated",
      update: trimChanges({
        courseId: result.courseId,
        archived: result.archived,
        title:
          result.changes.course.previousTitle ?? result.changes.course.title,
        changes: result.changes,
      }),
      newModules: result.newModules,
    };
  }
  return trimRefusal(result);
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

function trimChanges(
  update: Omit<CourseUpdatePreview, "fingerprint"> & { fingerprint?: string },
): TCourseChangesData {
  const changes: CourseChanges = update.changes;
  return {
    courseId: update.courseId,
    title: update.title,
    archived: update.archived,
    completeness: changes.completeness,
    course: changes.course,
    hasChanges: changes.hasChanges,
    groups: groupCourseChanges(changes, LISTED_CHANGES),
    fingerprint: update.fingerprint,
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
