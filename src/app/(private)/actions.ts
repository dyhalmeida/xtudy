"use server";

import { refresh } from "next/cache";

import type { TLessonCompletionState } from "@/components/phase-list/journey.types";
import { requireSignedIn } from "@/server/auth/session";

/**
 * Completes a Lesson for the day the Learner chose, from a form with
 * `lessonId` and `studyDay`. A Lesson completed before counts as done: its XP
 * is not awarded again.
 */
export async function completeLessonFromJourney(
  _state: TLessonCompletionState,
  formData: FormData,
): Promise<TLessonCompletionState> {
  const { learner, application } = await requireSignedIn();
  const result = await application.completeLesson(learner, new Date(), {
    lessonId: textOf(formData.get("lessonId")),
    studyDay: textOf(formData.get("studyDay")),
  });
  if (
    result.status === "day_not_allowed" ||
    result.status === "lesson_not_found"
  ) {
    return { status: result.status };
  }

  // The Lesson, the progress, the current Phase and the XP Balance all change.
  refresh();
  return { status: "completed" };
}

function textOf(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
