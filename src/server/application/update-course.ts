import { and, asc, eq, inArray } from "drizzle-orm";
import type { CourseMap } from "@/lib/course-map/schema";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  courseSection,
  lesson,
  lessonCompletion,
} from "@/server/db/schema";
import type { Learner } from "./learner";
import {
  type CourseChanges,
  type CourseSnapshot,
  type CourseUpdatePlan,
  planCourseUpdate,
} from "./plan-course-update";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Reader = Database | Transaction;

/** Rows per INSERT or DELETE, well below PostgreSQL's parameter limit. */
const WRITE_BATCH = 1_000;

/** What a re-import of the Course would change, without saving anything. */
export async function previewCourseUpdate(
  db: Database,
  learner: Learner,
  now: Date,
  courseId: string,
  map: CourseMap,
): Promise<CourseChanges | null> {
  const snapshot = await readSnapshot(db, learner, courseId, false);
  // The Course was deleted since it was found.
  if (!snapshot) return null;
  return planCourseUpdate(snapshot, map, now).changes;
}

export type AppliedCourseUpdate = {
  changes: CourseChanges;
  /** The Modules the re-import added. No Journey holds them yet. */
  newModules: { id: string; title: string }[];
};

/**
 * Re-imports a Course of the Catalog from a newer Course Map, in one
 * transaction. The Course and its Lessons are locked first, so a re-import
 * running at the same time waits, and a Lesson cannot be completed between
 * the moment its completion is read and the moment it is deleted. Returns
 * null when the Course is gone or, once the lock is held, when `approves`
 * rejects the plan: nothing is written then.
 */
export async function applyCourseUpdate(
  db: Database,
  learner: Learner,
  now: Date,
  courseId: string,
  map: CourseMap,
  approves: (changes: CourseChanges) => boolean = () => true,
): Promise<AppliedCourseUpdate | null> {
  return db.transaction(async (tx) => {
    const snapshot = await readSnapshot(tx, learner, courseId, true);
    // The Course was deleted since it was found.
    if (!snapshot) return null;
    const plan = planCourseUpdate(snapshot, map, now);
    if (!approves(plan.changes)) return null;
    if (!plan.changes.hasChanges) {
      return { changes: plan.changes, newModules: [] };
    }
    const newModules = await writePlan(tx, courseId, snapshot, plan);
    return { changes: plan.changes, newModules };
  });
}

async function readSnapshot(
  db: Reader,
  learner: Learner,
  courseId: string,
  lock: boolean,
): Promise<CourseSnapshot | null> {
  const courseQuery = db
    .select({ id: course.id, title: course.title, url: course.url })
    .from(course)
    .where(and(eq(course.id, courseId), eq(course.learnerId, learner.id)));
  const [found] = lock ? await courseQuery.for("update") : await courseQuery;
  if (!found) return null;

  if (lock) {
    // Holds back completions of these Lessons until the transaction ends.
    await db
      .select({ id: lesson.id })
      .from(lesson)
      .where(eq(lesson.courseId, found.id))
      .for("update");
  }

  const [sections, modules, lessons] = await Promise.all([
    db
      .select({
        id: courseSection.id,
        sourceId: courseSection.sourceId,
        title: courseSection.title,
        position: courseSection.position,
      })
      .from(courseSection)
      .where(eq(courseSection.courseId, found.id))
      .orderBy(asc(courseSection.position)),
    db
      .select({
        id: courseModule.id,
        sourceId: courseModule.sourceId,
        title: courseModule.title,
        position: courseModule.position,
        sectionId: courseModule.sectionId,
      })
      .from(courseModule)
      .where(eq(courseModule.courseId, found.id))
      .orderBy(asc(courseModule.position)),
    db
      .select({
        id: lesson.id,
        sourceId: lesson.sourceId,
        moduleId: lesson.moduleId,
        title: lesson.title,
        type: lesson.type,
        url: lesson.url,
        groupLabel: lesson.groupLabel,
        durationSeconds: lesson.durationSeconds,
        position: lesson.position,
        archivedAt: lesson.archivedAt,
        completionId: lessonCompletion.id,
      })
      .from(lesson)
      .innerJoin(courseModule, eq(courseModule.id, lesson.moduleId))
      .leftJoin(
        lessonCompletion,
        and(
          eq(lessonCompletion.lessonId, lesson.id),
          eq(lessonCompletion.learnerId, learner.id),
        ),
      )
      .where(eq(lesson.courseId, found.id))
      .orderBy(asc(courseModule.position), asc(lesson.position)),
  ]);

  return {
    title: found.title,
    url: found.url,
    sections,
    modules,
    lessons: lessons.map(({ completionId, ...row }) => ({
      ...row,
      completed: completionId !== null,
    })),
  };
}

/** Writes the plan's rows and returns the Modules it added. */
async function writePlan(
  tx: Transaction,
  courseId: string,
  snapshot: CourseSnapshot,
  plan: CourseUpdatePlan,
): Promise<{ id: string; title: string }[]> {
  if (plan.course) {
    await tx.update(course).set(plan.course).where(eq(course.id, courseId));
  }

  // Sections first, then Modules, then Lessons, so every row can point to the
  // one above it. Deletions run last, bottom up, once nothing points to them.
  const sectionIds = new Map(
    snapshot.sections.map((row) => [row.sourceId, row.id]),
  );
  for (const batch of batches(plan.sections.insert)) {
    const rows = await tx
      .insert(courseSection)
      .values(batch.map((row) => ({ ...row, courseId })))
      .returning({ id: courseSection.id, sourceId: courseSection.sourceId });
    for (const row of rows) sectionIds.set(row.sourceId, row.id);
  }
  await Promise.all(
    plan.sections.update.map(({ id, title, position }) =>
      tx
        .update(courseSection)
        .set({ title, position })
        .where(eq(courseSection.id, id)),
    ),
  );
  const sectionIdOf = (sourceId: string | null): string | null =>
    sourceId === null ? null : (sectionIds.get(sourceId) ?? null);

  const moduleIds = new Map(
    snapshot.modules.map((row) => [row.sourceId, row.id]),
  );
  const newModules: { id: string; title: string }[] = [];
  for (const batch of batches(plan.modules.insert)) {
    const rows = await tx
      .insert(courseModule)
      .values(
        batch.map((row) => ({
          courseId,
          sourceId: row.sourceId,
          title: row.title,
          position: row.position,
          sectionId: sectionIdOf(row.sectionSourceId),
        })),
      )
      .returning({
        id: courseModule.id,
        sourceId: courseModule.sourceId,
        title: courseModule.title,
      });
    for (const row of rows) {
      moduleIds.set(row.sourceId, row.id);
      newModules.push({ id: row.id, title: row.title });
    }
  }
  await Promise.all(
    plan.modules.update.map((row) =>
      tx
        .update(courseModule)
        .set({
          title: row.title,
          position: row.position,
          sectionId: sectionIdOf(row.sectionSourceId),
        })
        .where(eq(courseModule.id, row.id)),
    ),
  );
  const moduleIdOf = (sourceId: string): string => {
    const id = moduleIds.get(sourceId);
    if (!id) throw new Error(`Module ${sourceId} was not saved`);
    return id;
  };

  const lessonValues = (
    row: CourseUpdatePlan["lessons"]["insert"][number],
  ) => ({
    moduleId: moduleIdOf(row.moduleSourceId),
    title: row.title,
    type: row.type,
    url: row.url,
    groupLabel: row.groupLabel,
    durationSeconds: row.durationSeconds,
    position: row.position,
    archivedAt: plan.lessons.archivedAt.get(row.sourceId) ?? null,
  });
  for (const batch of batches(plan.lessons.insert)) {
    await tx.insert(lesson).values(
      batch.map((row) => ({
        ...lessonValues(row),
        courseId,
        sourceId: row.sourceId,
      })),
    );
  }
  await Promise.all(
    plan.lessons.update.map((row) =>
      tx.update(lesson).set(lessonValues(row)).where(eq(lesson.id, row.id)),
    ),
  );

  for (const batch of batches(plan.lessons.remove)) {
    await tx.delete(lesson).where(inArray(lesson.id, batch));
  }
  // Removing a Module also takes it out of every Journey that held it.
  for (const batch of batches(plan.modules.remove)) {
    await tx.delete(courseModule).where(inArray(courseModule.id, batch));
  }
  for (const batch of batches(plan.sections.remove)) {
    await tx.delete(courseSection).where(inArray(courseSection.id, batch));
  }

  return newModules;
}

function batches<T>(rows: T[]): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < rows.length; start += WRITE_BATCH) {
    result.push(rows.slice(start, start + WRITE_BATCH));
  }
  return result;
}
