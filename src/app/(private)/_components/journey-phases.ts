import type {
  IJourneyPhase,
  TPhaseStatus,
} from "@/components/phase-list/journey.types";
import type {
  ActiveJourney,
  JourneyPhase,
} from "@/server/application/read-active-journey";

/**
 * The Active Journey as the Phase list shows it, with each Lesson's XP and
 * Lesson Completion. Modules whose Lessons were not loaded show their totals
 * and link to the Catalog page that lists them.
 */
export function toJourneyPhases(journey: ActiveJourney): IJourneyPhase[] {
  return journey.phases.map((phase) => ({
    id: phase.id,
    title: phase.title,
    status: statusOf(phase),
    modules: phase.modules.map((module) => ({
      id: module.id,
      title: module.title,
      courseTitle: module.courseTitle,
      lessons: (module.lessons ?? []).map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        durationMinutes: minutesOf(lesson.durationSeconds),
        xp: lesson.xp,
        url: lesson.url,
        completedOn: lesson.completedOn,
        group: lesson.group,
        archived: lesson.archived,
      })),
      collapsed:
        module.lessons === null
          ? {
              lessonCount: module.lessonCount,
              completedLessons: module.completedLessonCount,
              totalMinutes: minutesOf(module.videoDurationSeconds) ?? 0,
              completedMinutes:
                minutesOf(module.completedVideoDurationSeconds) ?? 0,
              href: `/catalogo/cursos/${module.courseId}/modulos/${module.id}`,
            }
          : undefined,
    })),
  }));
}

function statusOf(phase: JourneyPhase): TPhaseStatus {
  if (phase.current) return "current";
  return phase.completed ? "done" : "upcoming";
}

/** Whole minutes, at least 1 for any known length. */
function minutesOf(seconds: number | null): number | null {
  if (seconds === null) return null;
  return seconds === 0 ? 0 : Math.max(1, Math.round(seconds / 60));
}
