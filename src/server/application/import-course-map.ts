import type { CourseMap } from "@/lib/course-map/schema";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  courseSection,
  lesson,
} from "@/server/db/schema";
import { fingerprintOfChanges } from "./course-changes-fingerprint";
import {
  type CourseMapInput,
  type CourseMapRefusal,
  findCourseBySourceId,
  readCourseMapInput,
} from "./course-map-input";
import type { Learner } from "./learner";
import type { CourseChanges } from "./plan-course-update";
import { hasPostgresCode, UNIQUE_VIOLATION } from "./postgres-error";
import { applyCourseUpdate } from "./update-course";

export type CourseMapImportInput = CourseMapInput & {
  /**
   * What the Learner saw in the preview: a new Course, or an update of one in
   * the Catalog. When the Catalog no longer agrees, nothing is saved, so a
   * confirmation never applies changes the Learner did not review.
   */
  previewed?: "new_course" | "update";
  /**
   * The fingerprint the preview of an update returned. It is required to
   * confirm an update: when the plan computed now differs, because the
   * Catalog changed since the preview, nothing is saved.
   */
  fingerprint?: string;
};

export type CourseMapImportResult =
  | { status: "imported"; courseId: string }
  | {
      status: "updated";
      courseId: string;
      /** The Course is archived and stays archived. */
      archived: boolean;
      changes: CourseChanges;
      /** Modules the re-import added, which no Journey holds yet. */
      newModules: { id: string; title: string }[];
    }
  /** The Catalog changed since the preview: the Learner must preview again. */
  | { status: "preview_outdated" }
  | CourseMapRefusal;

/** Rows per INSERT, well below PostgreSQL's limit of 65,535 parameters. */
const INSERT_BATCH = 1_000;

/**
 * Adds the Course described by a Course Map to the Learner's Catalog. The map
 * is validated again, whatever the preview said, and everything is saved in
 * one transaction, so a failed import leaves nothing behind.
 *
 * A Course whose `sourceId` is already in the Catalog is re-imported instead:
 * it is updated in place, matching its items by `sourceId`, so Lesson
 * Completions and XP survive (see `plan-course-update.ts`).
 */
export async function importCourseMap(
  db: Database,
  learner: Learner,
  now: Date,
  input: CourseMapImportInput,
): Promise<CourseMapImportResult> {
  const read = readCourseMapInput(input);
  if (read.status !== "valid") return read;

  const existing = await findCourseBySourceId(
    db,
    learner,
    read.map.course.sourceId,
  );
  if (existing) {
    if (input.previewed === "new_course") return { status: "preview_outdated" };
    return updateCourse(db, learner, now, existing, read.map, input);
  }
  if (input.previewed === "update") return { status: "preview_outdated" };

  try {
    const courseId = await saveCourse(db, learner, read.map);
    return { status: "imported", courseId };
  } catch (error) {
    if (!hasPostgresCode(error, UNIQUE_VIOLATION)) throw error;
    // Another request imported the same Course in the meantime.
    const raced = await findCourseBySourceId(
      db,
      learner,
      read.map.course.sourceId,
    );
    if (raced && input.previewed === "new_course") {
      return { status: "preview_outdated" };
    }
    if (raced) return updateCourse(db, learner, now, raced, read.map, input);
    throw error;
  }
}

async function updateCourse(
  db: Database,
  learner: Learner,
  now: Date,
  existing: { id: string; archived: boolean },
  map: CourseMap,
  input: CourseMapImportInput,
): Promise<CourseMapImportResult> {
  // Without a preview there is nothing to compare with, and the update goes
  // through; with one, only the plan the Learner reviewed is applied.
  const reviewed = input.previewed === "update";
  const applied = await applyCourseUpdate(
    db,
    learner,
    now,
    existing.id,
    map,
    (changes) =>
      !reviewed || fingerprintOfChanges(changes) === input.fingerprint,
  );
  // The Course was deleted after the preview, or its plan is not the one the
  // Learner reviewed.
  if (!applied) return { status: "preview_outdated" };
  // An archived Course stays archived and out of the module picker, so its new
  // Modules are not offered to the Journey. They are in the Catalog for when
  // the Learner restores it.
  return {
    status: "updated",
    courseId: existing.id,
    archived: existing.archived,
    ...applied,
    newModules: existing.archived ? [] : applied.newModules,
  };
}

async function saveCourse(
  db: Database,
  learner: Learner,
  map: CourseMap,
): Promise<string> {
  return db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(course)
      .values({
        learnerId: learner.id,
        sourceId: map.course.sourceId,
        title: map.course.title,
        url: map.course.url,
      })
      .returning({ id: course.id });
    if (!saved) throw new Error("The Course was not saved");

    const sectionIdOfModule = new Map<string, string>();
    if (map.sections) {
      const sections = [];
      for (const batch of batches(
        map.sections.map((section, position) => ({
          courseId: saved.id,
          sourceId: section.sourceId,
          title: section.title,
          position,
        })),
      )) {
        sections.push(
          ...(await tx.insert(courseSection).values(batch).returning({
            id: courseSection.id,
            sourceId: courseSection.sourceId,
          })),
        );
      }
      const idOfSection = new Map(
        sections.map((row) => [row.sourceId, row.id]),
      );
      for (const section of map.sections) {
        const id = idOfSection.get(section.sourceId);
        if (!id) continue;
        for (const moduleId of section.moduleIds) {
          sectionIdOfModule.set(moduleId, id);
        }
      }
    }

    const modules = [];
    for (const batch of batches(
      map.modules.map((item, position) => ({
        courseId: saved.id,
        sectionId: sectionIdOfModule.get(item.sourceId) ?? null,
        sourceId: item.sourceId,
        title: item.title,
        position,
      })),
    )) {
      modules.push(
        ...(await tx.insert(courseModule).values(batch).returning({
          id: courseModule.id,
          sourceId: courseModule.sourceId,
        })),
      );
    }
    const idOfModule = new Map(modules.map((row) => [row.sourceId, row.id]));

    const lessons = map.modules.flatMap((item) => {
      const moduleId = idOfModule.get(item.sourceId);
      if (!moduleId) throw new Error(`Module ${item.sourceId} was not saved`);
      return item.lessons.map((entry, position) => ({
        courseId: saved.id,
        moduleId,
        sourceId: entry.sourceId,
        title: entry.title,
        type: entry.type,
        url: entry.url,
        groupLabel: entry.group ?? null,
        durationSeconds:
          entry.type === "video" ? (entry.durationSeconds ?? null) : null,
        position,
      }));
    });
    for (const batch of batches(lessons)) {
      await tx.insert(lesson).values(batch);
    }

    return saved.id;
  });
}

function batches<T>(rows: T[]): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < rows.length; start += INSERT_BATCH) {
    result.push(rows.slice(start, start + INSERT_BATCH));
  }
  return result;
}
