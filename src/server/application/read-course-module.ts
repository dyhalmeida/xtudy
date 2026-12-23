import { and, asc, count, desc, eq, gt, lt } from "drizzle-orm";
import type { LessonType } from "@/lib/course-map/schema";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  courseSection,
  lesson,
} from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";

export type CourseLesson = {
  id: string;
  title: string;
  type: LessonType;
  /** Link to the Lesson on the original platform. */
  url: string;
  /** Only videos have one, and it may be unknown. */
  durationSeconds: number | null;
  /** An Archived Lesson: completed, then gone from the original platform. */
  archived: boolean;
};

/** Neighbouring Lessons that share a Lesson Group label, or have none. */
export type CourseLessonGroup = {
  label: string | null;
  lessons: CourseLesson[];
};

type ModuleLink = { id: string; title: string };

export type CourseModuleDetail = {
  id: string;
  title: string;
  /** Position of the Module in the Course, from 1. */
  number: number;
  totalModules: number;
  course: { id: string; title: string };
  sectionTitle: string | null;
  previous: ModuleLink | null;
  next: ModuleLink | null;
  lessonGroups: CourseLessonGroup[];
};

/**
 * A Module of a Course in the Learner's Catalog with its Lessons in order, or
 * null when the Learner has no such Module in that Course.
 */
export async function readCourseModule(
  db: Database,
  learner: Learner,
  _now: Date,
  input: { courseId: string; moduleId: string },
): Promise<CourseModuleDetail | null> {
  if (!isCatalogId(input.courseId) || !isCatalogId(input.moduleId)) return null;

  const [found] = await db
    .select({
      id: courseModule.id,
      title: courseModule.title,
      position: courseModule.position,
      courseId: course.id,
      courseTitle: course.title,
      sectionTitle: courseSection.title,
    })
    .from(courseModule)
    .innerJoin(course, eq(course.id, courseModule.courseId))
    .leftJoin(courseSection, eq(courseSection.id, courseModule.sectionId))
    .where(
      and(
        eq(courseModule.id, input.moduleId),
        eq(course.id, input.courseId),
        eq(course.learnerId, learner.id),
      ),
    );
  if (!found) return null;

  const neighbour = { id: courseModule.id, title: courseModule.title };
  const sameCourse = eq(courseModule.courseId, found.courseId);
  const [lessons, [previous], [next], [total]] = await Promise.all([
    db
      .select({
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        url: lesson.url,
        durationSeconds: lesson.durationSeconds,
        groupLabel: lesson.groupLabel,
        archivedAt: lesson.archivedAt,
      })
      .from(lesson)
      .where(eq(lesson.moduleId, found.id))
      .orderBy(asc(lesson.position)),
    db
      .select(neighbour)
      .from(courseModule)
      .where(and(sameCourse, lt(courseModule.position, found.position)))
      .orderBy(desc(courseModule.position))
      .limit(1),
    db
      .select(neighbour)
      .from(courseModule)
      .where(and(sameCourse, gt(courseModule.position, found.position)))
      .orderBy(asc(courseModule.position))
      .limit(1),
    db.select({ value: count() }).from(courseModule).where(sameCourse),
  ]);

  const lessonGroups: CourseLessonGroup[] = [];
  for (const { groupLabel, archivedAt, ...row } of lessons) {
    const entry = { ...row, archived: archivedAt !== null };
    const current = lessonGroups.at(-1);
    if (current && current.label === groupLabel) current.lessons.push(entry);
    else lessonGroups.push({ label: groupLabel, lessons: [entry] });
  }

  return {
    id: found.id,
    title: found.title,
    number: found.position + 1,
    totalModules: total?.value ?? 0,
    course: { id: found.courseId, title: found.courseTitle },
    sectionTitle: found.sectionTitle,
    previous: previous ?? null,
    next: next ?? null,
    lessonGroups,
  };
}
