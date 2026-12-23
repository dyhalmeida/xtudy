import type { CourseMap } from "@/lib/course-map/schema";
import {
  type CourseMapSummary,
  summarizeCourseMap,
} from "@/lib/course-map/summary";
import type { Database } from "@/server/db/client";
import {
  type CourseMapInput,
  type CourseMapRefusal,
  findCourseBySourceId,
  readCourseMapInput,
} from "./course-map-input";
import type { Learner } from "./learner";

export type PreviewModule = {
  title: string;
  lessons: number;
  /** Sum of the known video durations, in seconds. */
  videoDurationSeconds: number;
  videosWithoutDuration: number;
};

export type PreviewSection = {
  /** Null when the map has no sections. */
  title: string | null;
  modules: PreviewModule[];
};

export type CoursePreview = Pick<
  CourseMapSummary,
  | "title"
  | "completeness"
  | "sections"
  | "modules"
  | "lessons"
  | "lessonsByType"
  | "videoDurationSeconds"
> & {
  /** Host of the original platform. */
  host: string;
  structure: PreviewSection[];
  videosWithoutDuration: { moduleTitle: string; lessonTitle: string }[];
};

export type CourseMapPreviewResult =
  { status: "ready"; preview: CoursePreview } | CourseMapRefusal;

/**
 * Shows what importing a Course Map would add to the Catalog. Saves nothing.
 */
export async function previewCourseMap(
  db: Database,
  learner: Learner,
  _now: Date,
  input: CourseMapInput,
): Promise<CourseMapPreviewResult> {
  const read = readCourseMapInput(input);
  if (read.status !== "valid") return read;

  const existing = await findCourseBySourceId(
    db,
    learner,
    read.map.course.sourceId,
  );
  if (existing) return { status: "already_in_catalog", course: existing };

  return { status: "ready", preview: previewOf(read.map) };
}

function previewOf(map: CourseMap): CoursePreview {
  const summary = summarizeCourseMap(map);
  const modulesById = new Map(
    map.modules.map((item) => [item.sourceId, previewModuleOf(item)]),
  );
  const structure: PreviewSection[] = map.sections
    ? map.sections.map((section) => ({
        title: section.title,
        modules: section.moduleIds.flatMap((id) => modulesById.get(id) ?? []),
      }))
    : [{ title: null, modules: [...modulesById.values()] }];

  return {
    title: summary.title,
    host: new URL(map.course.url).host,
    completeness: summary.completeness,
    sections: summary.sections,
    modules: summary.modules,
    lessons: summary.lessons,
    lessonsByType: summary.lessonsByType,
    videoDurationSeconds: summary.videoDurationSeconds,
    structure,
    videosWithoutDuration: summary.videosWithoutDuration.map((video) => {
      const [, moduleIndex] = video.path;
      const module =
        typeof moduleIndex === "number" ? map.modules[moduleIndex] : undefined;
      return { moduleTitle: module?.title ?? "", lessonTitle: video.title };
    }),
  };
}

function previewModuleOf(item: CourseMap["modules"][number]): PreviewModule {
  let videoDurationSeconds = 0;
  let videosWithoutDuration = 0;
  for (const lesson of item.lessons) {
    if (lesson.type !== "video") continue;
    if (lesson.durationSeconds === undefined) videosWithoutDuration += 1;
    else videoDurationSeconds += lesson.durationSeconds;
  }
  return {
    title: item.title,
    lessons: item.lessons.length,
    videoDurationSeconds,
    videosWithoutDuration,
  };
}
