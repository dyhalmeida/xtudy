import type { CourseMap, CourseMapIssue, LessonType } from "./schema";

export type VideoWithoutDuration = {
  path: CourseMapIssue["path"];
  sourceId: string;
  title: string;
};

export type CourseMapSummary = {
  title: string;
  completeness: CourseMap["completeness"];
  sections: number;
  modules: number;
  lessons: number;
  lessonsByType: Record<LessonType, number>;
  /** Sum of the known video durations, in seconds. */
  videoDurationSeconds: number;
  /** Videos whose duration the platform did not give: they earn fixed XP. */
  videosWithoutDuration: VideoWithoutDuration[];
};

export function summarizeCourseMap(map: CourseMap): CourseMapSummary {
  const lessonsByType: Record<LessonType, number> = {
    video: 0,
    text: 0,
    link: 0,
    quiz: 0,
  };
  const videosWithoutDuration: VideoWithoutDuration[] = [];
  let lessons = 0;
  let videoDurationSeconds = 0;

  map.modules.forEach((courseModule, moduleIndex) => {
    courseModule.lessons.forEach((lesson, lessonIndex) => {
      lessons += 1;
      lessonsByType[lesson.type] += 1;
      if (lesson.type !== "video") {
        return;
      }
      if (lesson.durationSeconds === undefined) {
        videosWithoutDuration.push({
          path: ["modules", moduleIndex, "lessons", lessonIndex],
          sourceId: lesson.sourceId,
          title: lesson.title,
        });
        return;
      }
      videoDurationSeconds += lesson.durationSeconds;
    });
  });

  return {
    title: map.course.title,
    completeness: map.completeness,
    sections: map.sections?.length ?? 0,
    modules: map.modules.length,
    lessons,
    lessonsByType,
    videoDurationSeconds,
    videosWithoutDuration,
  };
}
