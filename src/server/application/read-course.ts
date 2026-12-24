import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  courseSection,
  lesson,
  lessonCompletion,
} from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";

export type CourseOutlineModule = {
  id: string;
  title: string;
  /** Position of the Module in the Course, from 1. */
  number: number;
  lessons: number;
  /** Sum of the known video durations, in seconds. */
  videoDurationSeconds: number;
  videosWithoutDuration: number;
  /**
   * The Module left the original platform and stays only for the Archived
   * Lessons it holds, which are all its Lessons.
   */
  archived: boolean;
};

export type CourseOutlineSection = {
  /** Null for the single implicit section of a Course without sections. */
  id: string | null;
  title: string | null;
  modules: CourseOutlineModule[];
};

/**
 * A Course by section and Module, with totals but no Lessons: those load one
 * Module at a time, so a Course with thousands of Lessons stays light.
 */
export type CourseOutline = {
  id: string;
  title: string;
  url: string;
  host: string;
  /** The Learner archived the Course: it is out of the Catalog list. */
  archived: boolean;
  /**
   * Lessons completed in this Course. Above zero the Course can be archived
   * but not deleted.
   */
  completedLessons: number;
  modules: number;
  lessons: number;
  videoDurationSeconds: number;
  videosWithoutDuration: number;
  sections: CourseOutlineSection[];
};

/** A Course of the Learner's Catalog, or null when they have no such Course. */
export async function readCourse(
  db: Database,
  learner: Learner,
  _now: Date,
  input: { courseId: string },
): Promise<CourseOutline | null> {
  if (!isCatalogId(input.courseId)) return null;

  const [found] = await db
    .select({
      id: course.id,
      title: course.title,
      url: course.url,
      archivedAt: course.archivedAt,
    })
    .from(course)
    .where(
      and(eq(course.id, input.courseId), eq(course.learnerId, learner.id)),
    );
  if (!found) return null;

  const [sections, modules, completions] = await Promise.all([
    db
      .select({ id: courseSection.id, title: courseSection.title })
      .from(courseSection)
      .where(eq(courseSection.courseId, found.id))
      .orderBy(asc(courseSection.position)),
    db
      .select({
        id: courseModule.id,
        title: courseModule.title,
        sectionId: courseModule.sectionId,
        position: courseModule.position,
        lessons: sql<number>`count(${lesson.id})::int`,
        videoDurationSeconds: sql<number>`coalesce(sum(${lesson.durationSeconds}), 0)::int`,
        videosWithoutDuration: sql<number>`(count(*) filter (where ${lesson.type} = 'video' and ${lesson.durationSeconds} is null))::int`,
        archivedLessons: sql<number>`(count(${lesson.id}) filter (where ${lesson.archivedAt} is not null))::int`,
      })
      .from(courseModule)
      .leftJoin(lesson, eq(lesson.moduleId, courseModule.id))
      .where(eq(courseModule.courseId, found.id))
      .groupBy(courseModule.id)
      .orderBy(asc(courseModule.position)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(lessonCompletion)
      .innerJoin(lesson, eq(lesson.id, lessonCompletion.lessonId))
      .where(eq(lesson.courseId, found.id)),
  ]);

  // One pass over the Modules, kept in order inside each section.
  const modulesBySection = new Map<string | null, CourseOutlineModule[]>();
  for (const { sectionId, position, archivedLessons, ...row } of modules) {
    const list = modulesBySection.get(sectionId) ?? [];
    list.push({
      ...row,
      number: position + 1,
      archived: row.lessons > 0 && archivedLessons === row.lessons,
    });
    modulesBySection.set(sectionId, list);
  }
  // A re-import from a map without sections can leave Modules outside the
  // sections that remain: they form an implicit section of their own, placed
  // in Course order by its first Module.
  const sectionGroups: CourseOutlineSection[] = sections.map((section) => ({
    ...section,
    modules: modulesBySection.get(section.id) ?? [],
  }));
  const withoutSection = modulesBySection.get(null) ?? [];
  const outlineSections = [...sectionGroups];
  if (sections.length === 0 || withoutSection.length > 0) {
    const first = withoutSection[0]?.number ?? 0;
    const after = sectionGroups.findIndex(
      (group) => (group.modules[0]?.number ?? Number.POSITIVE_INFINITY) > first,
    );
    outlineSections.splice(after === -1 ? sectionGroups.length : after, 0, {
      id: null,
      title: null,
      modules: withoutSection,
    });
  }

  let lessons = 0;
  let videoDurationSeconds = 0;
  let videosWithoutDuration = 0;
  for (const row of modules) {
    lessons += row.lessons;
    videoDurationSeconds += row.videoDurationSeconds;
    videosWithoutDuration += row.videosWithoutDuration;
  }

  const { archivedAt, ...courseColumns } = found;
  return {
    ...courseColumns,
    host: new URL(found.url).host,
    archived: archivedAt !== null,
    completedLessons: completions[0]?.count ?? 0,
    modules: modules.length,
    lessons,
    videoDurationSeconds,
    videosWithoutDuration,
    sections: outlineSections,
  };
}
