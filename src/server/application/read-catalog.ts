import { and, desc, eq, isNotNull, isNull, type SQL, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { course, courseModule, lesson } from "@/server/db/schema";
import type { Learner } from "./learner";

export type CatalogCourse = {
  id: string;
  title: string;
  /** Host of the original platform. */
  host: string;
  modules: number;
  lessons: number;
  /** Sum of the known video durations, in seconds. */
  videoDurationSeconds: number;
  videosWithoutDuration: number;
};

export type ArchivedCourse = CatalogCourse & { archivedAt: Date };

/**
 * The Courses in the Learner's Catalog list, most recently imported first.
 * Archived Courses are not here: see `readArchivedCourses`.
 */
export async function readCatalog(
  db: Database,
  learner: Learner,
  _now: Date,
): Promise<CatalogCourse[]> {
  const rows = await readCourses(db, learner, isNull(course.archivedAt));
  return rows.map(({ archivedAt: _archivedAt, ...row }) => row);
}

/** The Learner's archived Courses, the most recently archived first. */
export async function readArchivedCourses(
  db: Database,
  learner: Learner,
  _now: Date,
): Promise<ArchivedCourse[]> {
  const rows = await readCourses(db, learner, isNotNull(course.archivedAt));
  return rows
    .flatMap(({ archivedAt, ...row }) =>
      archivedAt ? [{ ...row, archivedAt }] : [],
    )
    .sort((a, b) => b.archivedAt.getTime() - a.archivedAt.getTime());
}

async function readCourses(db: Database, learner: Learner, visibility: SQL) {
  const rows = await db
    .select({
      id: course.id,
      title: course.title,
      url: course.url,
      archivedAt: course.archivedAt,
      modules: sql<number>`count(distinct ${courseModule.id})::int`,
      lessons: sql<number>`count(${lesson.id})::int`,
      videoDurationSeconds: sql<number>`coalesce(sum(${lesson.durationSeconds}), 0)::int`,
      videosWithoutDuration: sql<number>`(count(*) filter (where ${lesson.type} = 'video' and ${lesson.durationSeconds} is null))::int`,
    })
    .from(course)
    .leftJoin(courseModule, eq(courseModule.courseId, course.id))
    .leftJoin(lesson, eq(lesson.moduleId, courseModule.id))
    .where(and(eq(course.learnerId, learner.id), visibility))
    .groupBy(course.id)
    .orderBy(desc(course.createdAt), course.title);

  return rows.map(({ url, ...row }) => ({ ...row, host: new URL(url).host }));
}
