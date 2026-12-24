import { and, eq } from "drizzle-orm";
import { careerLevelReached, type ICareerLevel } from "@/lib/career-levels";
import type { Database } from "@/server/db/client";
import { course, lesson, lessonCompletion } from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import type { Learner } from "./learner";
import { lessonReward } from "./lesson-xp";
import { FOREIGN_KEY_VIOLATION, hasPostgresCode } from "./postgres-error";
import { lockLearnerForPurchases } from "./purchase-ledger";
import { completableStudyDays } from "./study-day";
import { sumXp } from "./xp-ledger";

export type LessonCompletionInput = {
  lessonId: string;
  /** The Study Day it counts for, as `YYYY-MM-DD`: today or yesterday. */
  studyDay: string;
};

export type CompletedLesson = {
  studyDay: string;
  xp: number;
  studyTimeSeconds: number;
};

export type LessonCompletionResult =
  | {
      status: "completed";
      completion: CompletedLesson;
      /** The Career Level this completion reaches, `null` when it stays put. */
      levelReached: ICareerLevel | null;
    }
  /** The Lesson was completed before: nothing changes, no XP is awarded. */
  | { status: "already_completed"; completion: CompletedLesson }
  | { status: "lesson_not_found" }
  /** Only today and yesterday, in São Paulo, can be chosen. */
  | { status: "day_not_allowed"; allowed: string[] };

/**
 * Records that the Learner finished a Lesson, for today or yesterday, and
 * awards its XP. A Lesson is completed once, across all Journeys, and the
 * completion is final. The database's unique key on the Lesson decides when
 * two requests race, so XP is never awarded twice.
 */
export async function completeLesson(
  db: Database,
  learner: Learner,
  now: Date,
  input: LessonCompletionInput,
): Promise<LessonCompletionResult> {
  const allowed = completableStudyDays(now);
  if (!allowed.includes(input.studyDay)) {
    return { status: "day_not_allowed", allowed };
  }
  if (!isCatalogId(input.lessonId)) return { status: "lesson_not_found" };

  const [found] = await db
    .select({ type: lesson.type, durationSeconds: lesson.durationSeconds })
    .from(lesson)
    .innerJoin(course, eq(course.id, lesson.courseId))
    .where(
      and(eq(lesson.id, input.lessonId), eq(course.learnerId, learner.id)),
    );
  if (!found) return { status: "lesson_not_found" };

  const reward = lessonReward(found);
  let recorded: { created: CompletedLesson; totalXp: number } | undefined;
  try {
    // The Learner lock makes the insert and the total one step: each
    // completion reads the total the previous one left, so exactly one of two
    // close completions sees the threshold crossed.
    recorded = await db.transaction(async (tx) => {
      await lockLearnerForPurchases(tx, learner);
      const [created] = await tx
        .insert(lessonCompletion)
        .values({
          learnerId: learner.id,
          lessonId: input.lessonId,
          studyDay: input.studyDay,
          xp: reward.xp,
          studyTimeSeconds: reward.studyTimeSeconds,
          completedAt: now,
        })
        .onConflictDoNothing({ target: lessonCompletion.lessonId })
        .returning(completionColumns);
      if (!created) return undefined;
      const { totalXp } = await sumXp(tx, learner);
      return { created, totalXp };
    });
  } catch (error) {
    // A re-import removed the Lesson after it was read above.
    if (hasPostgresCode(error, FOREIGN_KEY_VIOLATION)) {
      return { status: "lesson_not_found" };
    }
    throw error;
  }
  if (recorded) {
    const { created, totalXp } = recorded;
    return {
      status: "completed",
      completion: created,
      levelReached: careerLevelReached(totalXp - created.xp, totalXp),
    };
  }

  const [existing] = await db
    .select(completionColumns)
    .from(lessonCompletion)
    .where(
      and(
        eq(lessonCompletion.lessonId, input.lessonId),
        eq(lessonCompletion.learnerId, learner.id),
      ),
    );
  if (!existing) throw new Error("The Lesson Completion was not found");
  return { status: "already_completed", completion: existing };
}

const completionColumns = {
  studyDay: lessonCompletion.studyDay,
  xp: lessonCompletion.xp,
  studyTimeSeconds: lessonCompletion.studyTimeSeconds,
};
