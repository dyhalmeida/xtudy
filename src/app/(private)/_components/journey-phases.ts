import type {
  IJourneyModule,
  IJourneyPhase,
  TPhaseStatus,
} from "@/components/phase-list/journey.types";
import type {
  ActiveJourney,
  JourneyModule,
  JourneyPhase,
} from "@/server/application/read-active-journey";

/**
 * The Active Journey as the Phase list shows it, with each Lesson's XP and
 * Lesson Completion. Modules whose Lessons were not loaded show their totals,
 * and their Phase says where to load its Lessons from when it is opened.
 */
export function toJourneyPhases(journey: ActiveJourney): IJourneyPhase[] {
  return journey.phases.map((phase) => ({
    id: phase.id,
    title: phase.title,
    status: statusOf(phase),
    modules: toJourneyModules(phase.modules),
    lessonsUrl: phase.modules.some((module) => module.lessons === null)
      ? phaseLessonsUrl(phase.id)
      : undefined,
  }));
}

/** Modules as the Phase list shows them, collapsed when their Lessons are not loaded. */
export function toJourneyModules(modules: JourneyModule[]): IJourneyModule[] {
  return modules.map((module) => ({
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
          }
        : undefined,
  }));
}

/** The Route Handler that answers one Phase's Modules with their Lessons. */
export function phaseLessonsUrl(phaseId: string): string {
  return `/api/jornada-ativa/fases/${encodeURIComponent(phaseId)}/aulas`;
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
