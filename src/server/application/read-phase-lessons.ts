import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  journey,
  phase,
  phaseModule,
} from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";
import {
  groupLessonsByModule,
  type JourneyLesson,
  type JourneyModule,
  selectLessonRows,
} from "./read-active-journey";

/**
 * The Modules of one Phase of the Learner's Active Journey, in order, each
 * with its Lessons and the Learner's Lesson Completions, exactly as
 * `readActiveJourney` brings the current Phase's. Null when the Phase is not
 * in the Learner's Active Journey, which covers another Learner's Phases and
 * the Phases of their other Journeys.
 *
 * This is how the Learner opens any other Phase of the Active Journey to see
 * and complete its Lessons, one Phase at a time.
 */
export async function readPhaseLessons(
  db: Database,
  learner: Learner,
  _now: Date,
  input: { phaseId: string },
): Promise<JourneyModule[] | null> {
  if (!isCatalogId(input.phaseId)) return null;

  const ofPhase = eq(phaseModule.phaseId, input.phaseId);
  const [[found], moduleRows, lessonRows] = await Promise.all([
    db
      .select({ id: phase.id })
      .from(phase)
      .innerJoin(journey, eq(journey.id, phase.journeyId))
      .where(
        and(
          eq(phase.id, input.phaseId),
          eq(journey.learnerId, learner.id),
          eq(journey.active, true),
        ),
      ),
    db
      .select({
        id: courseModule.id,
        title: courseModule.title,
        courseId: course.id,
        courseTitle: course.title,
      })
      .from(phaseModule)
      .innerJoin(courseModule, eq(courseModule.id, phaseModule.moduleId))
      .innerJoin(course, eq(course.id, courseModule.courseId))
      .where(and(ofPhase, eq(course.learnerId, learner.id)))
      .orderBy(asc(phaseModule.position)),
    selectLessonRows(db, learner, ofPhase),
  ]);
  if (!found) return null;

  const lessonsOfModule = groupLessonsByModule(lessonRows);
  return moduleRows.map((row) => {
    const lessons = lessonsOfModule.get(row.id) ?? [];
    const completed = lessons.filter((item) => item.completedOn !== null);
    return {
      ...row,
      lessonCount: lessons.length,
      videoDurationSeconds: sumDurations(lessons),
      completedLessonCount: completed.length,
      completedVideoDurationSeconds: sumDurations(completed),
      archived: lessons.length > 0 && lessons.every((item) => item.archived),
      lessons,
    };
  });
}

function sumDurations(lessons: JourneyLesson[]): number {
  return lessons.reduce(
    (total, item) => total + (item.durationSeconds ?? 0),
    0,
  );
}
