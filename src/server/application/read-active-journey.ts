import {
  and,
  asc,
  eq,
  exists,
  inArray,
  isNull,
  type SQL,
  sql,
} from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  journey,
  lesson,
  lessonCompletion,
  phase,
  phaseModule,
} from "@/server/db/schema";
import type { Learner } from "./learner";
import { lessonReward } from "./lesson-xp";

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
  /**
   * The XP the Lesson awarded when it was completed, or the XP it awards
   * now while it is pending.
   */
  xp: number;
  /** The Study Day of its Lesson Completion, `YYYY-MM-DD`, or null. */
  completedOn: string | null;
  /** An Archived Lesson: completed, then gone from the original platform. */
  archived: boolean;
};

export type JourneyModule = {
  id: string;
  title: string;
  courseId: string;
  courseTitle: string;
  lessonCount: number;
  /** Sum of the known video durations, in seconds. */
  videoDurationSeconds: number;
  completedLessonCount: number;
  /** Sum of the known video durations of the completed Lessons, in seconds. */
  completedVideoDurationSeconds: number;
  /** The Module left the original platform and holds only Archived Lessons. */
  archived: boolean;
  /**
   * Only the current Phase's Modules carry their Lessons in the Active
   * Journey: null for the rest, which load with `readPhaseLessons`.
   */
  lessons: JourneyLesson[] | null;
};

export type JourneyPhase = {
  id: string;
  title: string;
  /**
   * The Phase the Learner is in: the first one with an incomplete Lesson.
   * No Phase is current once every Lesson is completed.
   */
  current: boolean;
  /** Every Lesson of the Phase is completed, and it has at least one. */
  completed: boolean;
  modules: JourneyModule[];
};

export type ActiveJourney = {
  id: string;
  title: string;
  phases: JourneyPhase[];
};

/**
 * The Learner's Active Journey, with its Phases and Modules in order, or null
 * when they have no Journey. Every Module has its Lesson counts and video
 * hours, completed and in total, but only the current Phase's Modules bring
 * their Lessons, so a Journey of thousands of Lessons stays light. The other
 * Phases load theirs with `readPhaseLessons` when the Learner opens them.
 *
 * Lesson Completions belong to the Lesson, not to a Journey, so a Lesson
 * completed through any Journey shows as completed in all of them.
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
  // Course could never be read through a Journey, and so are completions.
  const completionOfLesson = and(
    eq(lessonCompletion.lessonId, lesson.id),
    eq(lessonCompletion.learnerId, learner.id),
  );
  // The current Phase is the first one with an incomplete Lesson, found inside
  // the Lessons query so that all four reads run together.
  const currentPhaseId = db
    .select({ id: phase.id })
    .from(phase)
    .where(
      and(
        eq(phase.journeyId, active.id),
        exists(
          db
            .select({ one: sql`1` })
            .from(phaseModule)
            .innerJoin(lesson, eq(lesson.moduleId, phaseModule.moduleId))
            .innerJoin(course, eq(course.id, lesson.courseId))
            .leftJoin(lessonCompletion, completionOfLesson)
            .where(
              and(
                eq(phaseModule.phaseId, phase.id),
                eq(course.learnerId, learner.id),
                isNull(lessonCompletion.id),
              ),
            ),
        ),
      ),
    )
    .orderBy(asc(phase.position), asc(phase.id))
    .limit(1);

  const [phases, moduleRows, totals, lessonRows] = await Promise.all([
    db
      .select({ id: phase.id, title: phase.title })
      .from(phase)
      .where(eq(phase.journeyId, active.id))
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
        completedLessonCount: sql<number>`count(${lessonCompletion.id})::int`,
        completedVideoDurationSeconds: sql<number>`coalesce(sum(${lesson.durationSeconds}) filter (where ${lessonCompletion.id} is not null), 0)::int`,
        archivedLessonCount: sql<number>`(count(*) filter (where ${lesson.archivedAt} is not null))::int`,
      })
      .from(phaseModule)
      .innerJoin(lesson, eq(lesson.moduleId, phaseModule.moduleId))
      .innerJoin(course, eq(course.id, lesson.courseId))
      .leftJoin(lessonCompletion, completionOfLesson)
      .where(
        and(
          eq(phaseModule.journeyId, active.id),
          eq(course.learnerId, learner.id),
        ),
      )
      .groupBy(lesson.moduleId),
    selectLessonRows(db, learner, inArray(phaseModule.phaseId, currentPhaseId)),
  ]);
  // The current Phase has an incomplete Lesson, so it always brings Lessons.
  const currentPhase = lessonRows[0]?.phaseId ?? null;

  const lessonsOfModule = groupLessonsByModule(lessonRows);
  const totalsOfModule = new Map(totals.map((row) => [row.moduleId, row]));
  const modulesOfPhase = new Map<string, JourneyModule[]>();
  for (const { phaseId, ...row } of moduleRows) {
    const list = modulesOfPhase.get(phaseId) ?? [];
    const moduleTotals = totalsOfModule.get(row.id);
    list.push({
      ...row,
      lessonCount: moduleTotals?.lessonCount ?? 0,
      videoDurationSeconds: moduleTotals?.videoDurationSeconds ?? 0,
      completedLessonCount: moduleTotals?.completedLessonCount ?? 0,
      completedVideoDurationSeconds:
        moduleTotals?.completedVideoDurationSeconds ?? 0,
      archived:
        moduleTotals !== undefined &&
        moduleTotals.lessonCount > 0 &&
        moduleTotals.archivedLessonCount === moduleTotals.lessonCount,
      lessons:
        phaseId === currentPhase ? (lessonsOfModule.get(row.id) ?? []) : null,
    });
    modulesOfPhase.set(phaseId, list);
  }

  return {
    ...active,
    phases: phases.map((item) => {
      const modules = modulesOfPhase.get(item.id) ?? [];
      const lessonCount = sum(modules, (module) => module.lessonCount);
      return {
        ...item,
        current: item.id === currentPhase,
        completed:
          lessonCount > 0 &&
          sum(modules, (module) => module.completedLessonCount) === lessonCount,
        modules,
      };
    }),
  };
}

/**
 * The Lessons of the Modules in the Phases that `phaseCondition` selects, in
 * order, with the Learner's Lesson Completions. Courses are matched to the
 * Learner, so another Learner's Lessons never come through a Journey.
 */
export function selectLessonRows(
  db: Database,
  learner: Learner,
  phaseCondition: SQL,
) {
  return db
    .select({
      phaseId: phaseModule.phaseId,
      moduleId: lesson.moduleId,
      id: lesson.id,
      title: lesson.title,
      type: lesson.type,
      url: lesson.url,
      group: lesson.groupLabel,
      durationSeconds: lesson.durationSeconds,
      completedOn: lessonCompletion.studyDay,
      completedXp: lessonCompletion.xp,
      archivedAt: lesson.archivedAt,
    })
    .from(phaseModule)
    .innerJoin(lesson, eq(lesson.moduleId, phaseModule.moduleId))
    .innerJoin(course, eq(course.id, lesson.courseId))
    .leftJoin(
      lessonCompletion,
      and(
        eq(lessonCompletion.lessonId, lesson.id),
        eq(lessonCompletion.learnerId, learner.id),
      ),
    )
    .where(and(phaseCondition, eq(course.learnerId, learner.id)))
    .orderBy(asc(lesson.position));
}

type LessonRow = Awaited<ReturnType<typeof selectLessonRows>>[number];

/** Lesson rows as Journey Lessons, grouped by Module, in their order. */
export function groupLessonsByModule(
  rows: LessonRow[],
): Map<string, JourneyLesson[]> {
  const lessonsOfModule = new Map<string, JourneyLesson[]>();
  for (const {
    phaseId: _,
    moduleId,
    completedXp,
    archivedAt,
    ...row
  } of rows) {
    const list = lessonsOfModule.get(moduleId) ?? [];
    list.push({
      ...row,
      xp: completedXp ?? lessonReward(row).xp,
      archived: archivedAt !== null,
    });
    lessonsOfModule.set(moduleId, list);
  }
  return lessonsOfModule;
}

function sum<T>(items: T[], value: (item: T) => number): number {
  return items.reduce((total, item) => total + value(item), 0);
}
