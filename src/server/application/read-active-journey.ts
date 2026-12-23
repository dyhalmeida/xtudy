import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  journey,
  lesson,
  phase,
  phaseModule,
} from "@/server/db/schema";
import type { Learner } from "./learner";

export type JourneyLesson = {
  id: string;
  title: string;
  type: "video" | "text" | "link" | "quiz";
  /** Where the Lesson is watched or done, on the original platform. */
  url: string;
  /** Lesson Group label, when the Course has one. */
  group: string | null;
  /** Known video length, in seconds. */
  durationSeconds: number | null;
};

export type JourneyModule = {
  id: string;
  title: string;
  courseId: string;
  courseTitle: string;
  lessons: JourneyLesson[];
};

export type JourneyPhase = {
  id: string;
  title: string;
  modules: JourneyModule[];
};

export type ActiveJourney = {
  id: string;
  title: string;
  phases: JourneyPhase[];
};

/**
 * The Learner's Active Journey, with its Phases, Modules and Lessons in order,
 * or null when they have no Journey.
 */
export async function readActiveJourney(
  db: Database,
  learner: Learner,
  _now: Date,
): Promise<ActiveJourney | null> {
  const [active] = await db
    .select({ id: journey.id, title: journey.title })
    .from(journey)
    .where(and(eq(journey.learnerId, learner.id), eq(journey.active, true)));
  if (!active) return null;

  // Courses are matched to the Learner again, so a Module of someone else's
  // Course could never be read through a Journey.
  const [phases, moduleRows, lessonRows] = await Promise.all([
    db
      .select({ id: phase.id, title: phase.title })
      .from(phase)
      .where(eq(phase.journeyId, active.id))
      .orderBy(asc(phase.position)),
    db
      .select({
        phaseId: phaseModule.phaseId,
        id: courseModule.id,
        title: courseModule.title,
        courseId: course.id,
        courseTitle: course.title,
      })
      .from(phaseModule)
      .innerJoin(courseModule, eq(courseModule.id, phaseModule.moduleId))
      .innerJoin(course, eq(course.id, courseModule.courseId))
      .where(
        and(
          eq(phaseModule.journeyId, active.id),
          eq(course.learnerId, learner.id),
        ),
      )
      .orderBy(asc(phaseModule.position)),
    db
      .select({
        moduleId: lesson.moduleId,
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        url: lesson.url,
        group: lesson.groupLabel,
        durationSeconds: lesson.durationSeconds,
      })
      .from(phaseModule)
      .innerJoin(lesson, eq(lesson.moduleId, phaseModule.moduleId))
      .innerJoin(course, eq(course.id, lesson.courseId))
      .where(
        and(
          eq(phaseModule.journeyId, active.id),
          eq(course.learnerId, learner.id),
        ),
      )
      .orderBy(asc(lesson.position)),
  ]);

  const lessonsOfModule = new Map<string, JourneyLesson[]>();
  for (const { moduleId, ...row } of lessonRows) {
    const list = lessonsOfModule.get(moduleId) ?? [];
    list.push(row);
    lessonsOfModule.set(moduleId, list);
  }
  const modulesOfPhase = new Map<string, JourneyModule[]>();
  for (const { phaseId, ...row } of moduleRows) {
    const list = modulesOfPhase.get(phaseId) ?? [];
    list.push({ ...row, lessons: lessonsOfModule.get(row.id) ?? [] });
    modulesOfPhase.set(phaseId, list);
  }

  return {
    ...active,
    phases: phases.map((item) => ({
      ...item,
      modules: modulesOfPhase.get(item.id) ?? [],
    })),
  };
}
