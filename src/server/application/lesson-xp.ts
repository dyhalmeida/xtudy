import type { LessonType } from "@/lib/course-map/schema";

/** XP of a text, link, quiz, or video whose length is unknown. */
export const FIXED_LESSON_XP = 10;

export type LessonReward = {
  xp: number;
  /** Study Time the Lesson adds when completed. */
  studyTimeSeconds: number;
};

/**
 * What completing a Lesson is worth. A video with a known duration awards
 * 1 XP per minute, rounded, with a minimum of 1, and adds its duration to the
 * Study Time. Anything else awards a fixed 10 XP and adds no Study Time,
 * whatever duration the source declares.
 */
export function lessonReward(lesson: {
  type: LessonType;
  durationSeconds: number | null;
}): LessonReward {
  if (lesson.type !== "video" || lesson.durationSeconds === null) {
    return { xp: FIXED_LESSON_XP, studyTimeSeconds: 0 };
  }
  return {
    xp: Math.max(1, Math.round(lesson.durationSeconds / 60)),
    studyTimeSeconds: lesson.durationSeconds,
  };
}
