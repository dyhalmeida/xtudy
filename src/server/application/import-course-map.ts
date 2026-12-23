import type { CourseMap } from "@/lib/course-map/schema";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  courseSection,
  lesson,
} from "@/server/db/schema";
import {
  type CourseMapInput,
  type CourseMapRefusal,
  findCourseBySourceId,
  readCourseMapInput,
} from "./course-map-input";
import type { Learner } from "./learner";

export type CourseMapImportResult =
  { status: "imported"; courseId: string } | CourseMapRefusal;

/** Rows per INSERT, well below PostgreSQL's limit of 65,535 parameters. */
const LESSON_BATCH = 1_000;

/**
 * Adds the Course described by a Course Map to the Learner's Catalog. The map
 * is validated again, whatever the preview said, and everything is saved in
 * one transaction, so a failed import leaves nothing behind.
 *
 * A Course whose `sourceId` is already in the Catalog is refused: updating it
 * is a re-import, which matches items by `sourceId`.
 */
export async function importCourseMap(
  db: Database,
  learner: Learner,
  _now: Date,
  input: CourseMapInput,
): Promise<CourseMapImportResult> {
  const read = readCourseMapInput(input);
  if (read.status !== "valid") return read;

  const existing = await findCourseBySourceId(
    db,
    learner,
    read.map.course.sourceId,
  );
  if (existing) return { status: "already_in_catalog", course: existing };

  try {
    const courseId = await saveCourse(db, learner, read.map);
    return { status: "imported", courseId };
  } catch (error) {
    // Another request imported the same Course in the meantime.
    const raced = await findCourseBySourceId(
      db,
      learner,
      read.map.course.sourceId,
    );
    if (raced) return { status: "already_in_catalog", course: raced };
    throw error;
  }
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
      const sections = await tx
        .insert(courseSection)
        .values(
          map.sections.map((section, position) => ({
            courseId: saved.id,
            sourceId: section.sourceId,
            title: section.title,
            position,
          })),
        )
        .returning({ id: courseSection.id, sourceId: courseSection.sourceId });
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

    const modules = await tx
      .insert(courseModule)
      .values(
        map.modules.map((item, position) => ({
          courseId: saved.id,
          sectionId: sectionIdOfModule.get(item.sourceId) ?? null,
          sourceId: item.sourceId,
          title: item.title,
          position,
        })),
      )
      .returning({ id: courseModule.id, sourceId: courseModule.sourceId });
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
    for (let start = 0; start < lessons.length; start += LESSON_BATCH) {
      await tx
        .insert(lesson)
        .values(lessons.slice(start, start + LESSON_BATCH));
    }

    return saved.id;
  });
}
