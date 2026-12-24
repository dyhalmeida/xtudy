import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { course, lesson, lessonCompletion } from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";

export type ArchiveCourseResult =
  | { status: "archived" }
  | { status: "already_archived" }
  | { status: "course_not_found" };

/**
 * Archives a Course of the Learner's Catalog. It leaves the Catalog list and
 * the module picker, and nothing else changes: Lessons, completions, XP and
 * the Modules already in Journeys stay where they are.
 */
export async function archiveCourse(
  db: Database,
  learner: Learner,
  now: Date,
  input: { courseId: string },
): Promise<ArchiveCourseResult> {
  if (!isCatalogId(input.courseId)) return { status: "course_not_found" };

  const [archived] = await db
    .update(course)
    .set({ archivedAt: now })
    .where(
      and(
        eq(course.id, input.courseId),
        eq(course.learnerId, learner.id),
        isNull(course.archivedAt),
      ),
    )
    .returning({ id: course.id });
  if (archived) return { status: "archived" };
  return (await owns(db, learner, input.courseId))
    ? { status: "already_archived" }
    : { status: "course_not_found" };
}

export type RestoreCourseResult =
  | { status: "restored" }
  | { status: "not_archived" }
  | { status: "course_not_found" };

/** Brings an archived Course back to the Catalog list and the module picker. */
export async function restoreCourse(
  db: Database,
  learner: Learner,
  _now: Date,
  input: { courseId: string },
): Promise<RestoreCourseResult> {
  if (!isCatalogId(input.courseId)) return { status: "course_not_found" };

  const [restored] = await db
    .update(course)
    .set({ archivedAt: null })
    .where(
      and(
        eq(course.id, input.courseId),
        eq(course.learnerId, learner.id),
        isNotNull(course.archivedAt),
      ),
    )
    .returning({ id: course.id });
  if (restored) return { status: "restored" };
  return (await owns(db, learner, input.courseId))
    ? { status: "not_archived" }
    : { status: "course_not_found" };
}

export type DeleteCourseResult =
  | { status: "deleted" }
  /** Some Lesson was completed: the Course can only be archived. */
  | { status: "has_completions"; completedLessons: number }
  | { status: "course_not_found" };

/**
 * Deletes a Course nobody has studied, with its Modules in every Journey
 * (their Phases stay, possibly empty). The Course's Lessons are locked before
 * the completions are counted, so a completion committed a moment earlier is
 * seen and refuses the delete, and one that starts later waits and then finds
 * its Lesson gone. `lesson_completion.lesson_id` would refuse the delete too,
 * but only with a database error: this refuses it first.
 */
export async function deleteCourse(
  db: Database,
  learner: Learner,
  _now: Date,
  input: { courseId: string },
): Promise<DeleteCourseResult> {
  if (!isCatalogId(input.courseId)) return { status: "course_not_found" };

  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({ id: course.id })
      .from(course)
      .where(
        and(eq(course.id, input.courseId), eq(course.learnerId, learner.id)),
      )
      .for("update");
    if (!found) return { status: "course_not_found" } as const;

    await tx
      .select({ id: lesson.id })
      .from(lesson)
      .where(eq(lesson.courseId, found.id))
      .for("update");

    const [completions] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(lessonCompletion)
      .innerJoin(lesson, eq(lesson.id, lessonCompletion.lessonId))
      .where(eq(lesson.courseId, found.id));
    if (completions && completions.count > 0) {
      return {
        status: "has_completions",
        completedLessons: completions.count,
      } as const;
    }

    await tx.delete(course).where(eq(course.id, found.id));
    return { status: "deleted" } as const;
  });
}

async function owns(
  db: Database,
  learner: Learner,
  courseId: string,
): Promise<boolean> {
  const [found] = await db
    .select({ id: course.id })
    .from(course)
    .where(and(eq(course.id, courseId), eq(course.learnerId, learner.id)));
  return found !== undefined;
}
