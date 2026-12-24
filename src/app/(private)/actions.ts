"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import type { TLessonCompletionState } from "@/components/phase-list/journey.types";
import { CAREER_LEVELS } from "@/lib/career-levels";
import { requireSignedIn } from "@/server/auth/session";
import { LEVEL_REACHED_PARAM } from "./_components/level-reached";

/**
 * Completes a Lesson for the day the Learner chose, from a form with
 * `lessonId` and `studyDay`, and answers the day the Lesson Completion counts
 * for. A Lesson completed before counts as done: its XP is not awarded again,
 * and the answer gives the day it was completed then. A completion that
 * reaches a new Career Level redirects to the Journey with that level named.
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

  // The completed control disappears with the refresh, so a new Career Level
  // is acknowledged on the Journey the Learner lands on.
  if (result.status === "completed" && result.levelReached) {
    const level = result.levelReached;
    const index = CAREER_LEVELS.findIndex((item) => item.name === level.name);
    redirect(`/?${LEVEL_REACHED_PARAM}=${index}`);
  }

  // The Lesson, the progress, the current Phase and the XP Balance all change.
  refresh();
  return { status: "completed", completedOn: result.completion.studyDay };
}

function textOf(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
