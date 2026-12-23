import type { IJourneyPhase } from "@/components/phase-list/journey.types";
import type { ActiveJourney } from "@/server/application/read-active-journey";

/**
 * The Active Journey as the Phase list shows it. No Lesson Completion or XP
 * exists yet, so every Lesson is pending and carries no XP. Modules whose
 * Lessons were not loaded show their totals and link to the Catalog page that
 * lists them.
 */
export function toJourneyPhases(journey: ActiveJourney): IJourneyPhase[] {
  return journey.phases.map((phase) => ({
    id: phase.id,
    title: phase.title,
    status: phase.current ? "current" : "upcoming",
    modules: phase.modules.map((module) => ({
      id: module.id,
      title: module.title,
      courseTitle: module.courseTitle,
      lessons: (module.lessons ?? []).map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        durationMinutes: minutesOf(lesson.durationSeconds),
        xp: null,
        url: lesson.url,
        completedOn: null,
        group: lesson.group,
      })),
      collapsed:
        module.lessons === null
          ? {
              lessonCount: module.lessonCount,
              totalMinutes: minutesOf(module.videoDurationSeconds) ?? 0,
              href: `/catalogo/cursos/${module.courseId}/modulos/${module.id}`,
            }
          : undefined,
    })),
  }));
}

/** Whole minutes, at least 1 for any known length. */
function minutesOf(seconds: number | null): number | null {
  if (seconds === null) return null;
  return seconds === 0 ? 0 : Math.max(1, Math.round(seconds / 60));
}
