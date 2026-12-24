import type {
  IJourneyLesson,
  IJourneyModule,
  TLessonProgress,
} from "./journey.types";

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

/** A Module's progress, from its totals when its Lessons are not listed. */
export function moduleProgress(module: IJourneyModule): TLessonProgress {
  if (!module.collapsed) return lessonProgress(module.lessons);
  return {
    completedLessons: module.collapsed.completedLessons,
    totalLessons: module.collapsed.lessonCount,
    completedMinutes: module.collapsed.completedMinutes,
    totalMinutes: module.collapsed.totalMinutes,
  };
}

/** The sum of the progress of several Modules. */
export function modulesProgress(modules: IJourneyModule[]): TLessonProgress {
  const sum: TLessonProgress = {
    completedLessons: 0,
    totalLessons: 0,
    completedMinutes: 0,
    totalMinutes: 0,
  };
  for (const module of modules) {
    const progress = moduleProgress(module);
    sum.completedLessons += progress.completedLessons;
    sum.totalLessons += progress.totalLessons;
    sum.completedMinutes += progress.completedMinutes;
    sum.totalMinutes += progress.totalMinutes;
  }
  return sum;
}
