import type { IJourneyLesson, TLessonProgress } from "./journey.types";

/**
 * Counts completed Lessons and their Study Time. Lessons without a known
 * duration add 0 minutes, as the spec says.
 */
export function lessonProgress(lessons: IJourneyLesson[]): TLessonProgress {
  const progress: TLessonProgress = {
    completedLessons: 0,
    totalLessons: lessons.length,
    completedMinutes: 0,
    totalMinutes: 0,
  };

  for (const lesson of lessons) {
    const minutes = lesson.type === "video" ? (lesson.durationMinutes ?? 0) : 0;
    progress.totalMinutes += minutes;
    if (lesson.completedOn) {
      progress.completedLessons += 1;
      progress.completedMinutes += minutes;
    }
  }

  return progress;
}
