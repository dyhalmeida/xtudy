import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  journey,
  lesson,
  phase,
  phaseModule,
} from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";

export type JourneySummary = {
  id: string;
  title: string;
  active: boolean;
  phases: number;
  modules: number;
  lessons: number;
  /** Sum of the known video durations, in seconds. */
  videoDurationSeconds: number;
};

/**
 * The Learner's Journeys, the Active Journey first and then the most recently
 * updated, each with its totals.
 */
export async function listJourneys(
  db: Database,
  learner: Learner,
  _now: Date,
): Promise<JourneySummary[]> {
  const [rows, phaseTotals, moduleTotals] = await Promise.all([
    db
      .select({
        id: journey.id,
        title: journey.title,
        active: journey.active,
      })
      .from(journey)
      .where(eq(journey.learnerId, learner.id))
      .orderBy(
        desc(journey.active),
        desc(journey.updatedAt),
        desc(journey.createdAt),
        asc(journey.id),
      ),
    db
      .select({
        journeyId: phase.journeyId,
        phases: sql<number>`count(*)::int`,
      })
      .from(phase)
      .innerJoin(journey, eq(journey.id, phase.journeyId))
      .where(eq(journey.learnerId, learner.id))
      .groupBy(phase.journeyId),
    // Courses are matched to the Learner again, so a Module of someone else's
    // Course could never be counted through a Journey.
    db
      .select({
        journeyId: phaseModule.journeyId,
        modules: sql<number>`count(distinct ${phaseModule.moduleId})::int`,
        lessons: sql<number>`count(${lesson.id})::int`,
        videoDurationSeconds: sql<number>`coalesce(sum(${lesson.durationSeconds}), 0)::int`,
      })
      .from(phaseModule)
      .innerJoin(journey, eq(journey.id, phaseModule.journeyId))
      .innerJoin(courseModule, eq(courseModule.id, phaseModule.moduleId))
      .innerJoin(course, eq(course.id, courseModule.courseId))
      .leftJoin(lesson, eq(lesson.moduleId, courseModule.id))
      .where(
        and(
          eq(journey.learnerId, learner.id),
          eq(course.learnerId, learner.id),
        ),
      )
      .groupBy(phaseModule.journeyId),
  ]);

  const phasesOf = new Map(phaseTotals.map((row) => [row.journeyId, row]));
  const modulesOf = new Map(moduleTotals.map((row) => [row.journeyId, row]));
  return rows.map((row) => ({
    ...row,
    phases: phasesOf.get(row.id)?.phases ?? 0,
    modules: modulesOf.get(row.id)?.modules ?? 0,
    lessons: modulesOf.get(row.id)?.lessons ?? 0,
    videoDurationSeconds: modulesOf.get(row.id)?.videoDurationSeconds ?? 0,
  }));
}

export type JourneyDetailModule = {
  id: string;
  title: string;
  courseId: string;
  courseTitle: string;
  lessonCount: number;
  /** Sum of the known video durations, in seconds. */
  videoDurationSeconds: number;
};

export type JourneyDetailPhase = {
  id: string;
  title: string;
  modules: JourneyDetailModule[];
};

/** A Journey as the editor shows it: Phases and Modules, without Lessons. */
export type JourneyDetail = {
  id: string;
  title: string;
  active: boolean;
  phases: JourneyDetailPhase[];
};

/**
 * One of the Learner's Journeys with its Phases and Modules in order, or null
 * when the Learner has no such Journey, whoever else may own that identifier.
 */
export async function readJourney(
  db: Database,
  learner: Learner,
  _now: Date,
  input: { journeyId: string },
): Promise<JourneyDetail | null> {
  if (!isCatalogId(input.journeyId)) return null;

  const [found] = await db
    .select({ id: journey.id, title: journey.title, active: journey.active })
    .from(journey)
    .where(
      and(eq(journey.id, input.journeyId), eq(journey.learnerId, learner.id)),
    );
  if (!found) return null;

  const [phases, moduleRows, totals] = await Promise.all([
    db
      .select({ id: phase.id, title: phase.title })
      .from(phase)
      .where(eq(phase.journeyId, found.id))
      .orderBy(asc(phase.position), asc(phase.id)),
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
          eq(phaseModule.journeyId, found.id),
          eq(course.learnerId, learner.id),
        ),
      )
      .orderBy(asc(phaseModule.position), asc(phaseModule.id)),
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
          eq(phaseModule.journeyId, found.id),
          eq(course.learnerId, learner.id),
        ),
      )
      .groupBy(lesson.moduleId),
  ]);

  const totalsOf = new Map(totals.map((row) => [row.moduleId, row]));
  const modulesOfPhase = new Map<string, JourneyDetailModule[]>();
  for (const { phaseId, ...row } of moduleRows) {
    const list = modulesOfPhase.get(phaseId) ?? [];
    list.push({
      ...row,
      lessonCount: totalsOf.get(row.id)?.lessonCount ?? 0,
      videoDurationSeconds: totalsOf.get(row.id)?.videoDurationSeconds ?? 0,
    });
    modulesOfPhase.set(phaseId, list);
  }

  return {
    ...found,
    phases: phases.map((item) => ({
      ...item,
      modules: modulesOfPhase.get(item.id) ?? [],
    })),
  };
}
