import { desc, eq, sql } from "drizzle-orm";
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

/** The Courses in the Learner's Catalog, most recently imported first. */
export async function readCatalog(
  db: Database,
  learner: Learner,
  _now: Date,
): Promise<CatalogCourse[]> {
  const rows = await db
    .select({
      id: course.id,
      title: course.title,
      url: course.url,
      modules: sql<number>`count(distinct ${courseModule.id})::int`,
      lessons: sql<number>`count(${lesson.id})::int`,
      videoDurationSeconds: sql<number>`coalesce(sum(${lesson.durationSeconds}), 0)::int`,
      videosWithoutDuration: sql<number>`(count(*) filter (where ${lesson.type} = 'video' and ${lesson.durationSeconds} is null))::int`,
    })
    .from(course)
    .leftJoin(courseModule, eq(courseModule.courseId, course.id))
    .leftJoin(lesson, eq(lesson.moduleId, courseModule.id))
    .where(eq(course.learnerId, learner.id))
    .groupBy(course.id)
    .orderBy(desc(course.createdAt), course.title);

  return rows.map(({ url, ...row }) => ({ ...row, host: new URL(url).host }));
}
