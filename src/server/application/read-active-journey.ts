import { and, asc, eq, sql } from "drizzle-orm";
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
  lessonCount: number;
  /** Sum of the known video durations, in seconds. */
  videoDurationSeconds: number;
  /** Only the current Phase's Modules carry their Lessons: null for the rest. */
  lessons: JourneyLesson[] | null;
};

export type JourneyPhase = {
  id: string;
  title: string;
  /** The Phase the Learner is in: the first one, until completions exist. */
  current: boolean;
  modules: JourneyModule[];
};

export type ActiveJourney = {
  id: string;
  title: string;
  phases: JourneyPhase[];
};

/**
 * The Learner's Active Journey, with its Phases and Modules in order, or null
 * when they have no Journey. Every Module has its Lesson count and video
 * hours, but only the current Phase's Modules bring their Lessons, so a
 * Journey of thousands of Lessons stays light. The rest load from the Catalog
 * page of the Module when the Learner asks.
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
  // The current Phase is the first one, found inside the Lessons query so
  // that all four reads run together.
  const firstPhaseId = sql`(select ${phase.id} from ${phase} where ${phase.journeyId} = ${active.id} order by ${phase.position} limit 1)`;

  const [phases, moduleRows, totals, lessonRows] = await Promise.all([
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
        lessonCount: sql<number>`count(*)::int`,
        videoDurationSeconds: sql<number>`coalesce(sum(${lesson.durationSeconds}), 0)::int`,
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
      .groupBy(lesson.moduleId),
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
          eq(phaseModule.phaseId, firstPhaseId),
          eq(course.learnerId, learner.id),
        ),
      )
      .orderBy(asc(lesson.position)),
  ]);
  const currentPhaseId = phases[0]?.id;

  const lessonsOfModule = new Map<string, JourneyLesson[]>();
  for (const { moduleId, ...row } of lessonRows) {
    const list = lessonsOfModule.get(moduleId) ?? [];
    list.push(row);
    lessonsOfModule.set(moduleId, list);
  }
  const totalsOfModule = new Map(totals.map((row) => [row.moduleId, row]));
  const modulesOfPhase = new Map<string, JourneyModule[]>();
  for (const { phaseId, ...row } of moduleRows) {
    const list = modulesOfPhase.get(phaseId) ?? [];
    list.push({
      ...row,
      lessonCount: totalsOfModule.get(row.id)?.lessonCount ?? 0,
      videoDurationSeconds:
        totalsOfModule.get(row.id)?.videoDurationSeconds ?? 0,
      lessons:
        phaseId === currentPhaseId ? (lessonsOfModule.get(row.id) ?? []) : null,
    });
    modulesOfPhase.set(phaseId, list);
  }

  return {
    ...active,
    phases: phases.map((item) => ({
      ...item,
      current: item.id === currentPhaseId,
      modules: modulesOfPhase.get(item.id) ?? [],
    })),
  };
}
