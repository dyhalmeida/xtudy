import type { IJourneyPhase } from "@/components/phase-list/journey.types";
import type { ActiveJourney } from "@/server/application/read-active-journey";

/**
 * The Active Journey as the Phase list shows it. No Lesson Completion or XP
 * exists yet, so every Lesson is pending and carries no XP, and the first
 * Phase is where the Learner starts.
 */
export function toJourneyPhases(journey: ActiveJourney): IJourneyPhase[] {
  return journey.phases.map((phase, index) => ({
    id: phase.id,
    title: phase.title,
    status: index === 0 ? "current" : "upcoming",
    modules: phase.modules.map((module) => ({
      id: module.id,
      title: module.title,
      courseTitle: module.courseTitle,
      lessons: module.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        durationMinutes:
          lesson.durationSeconds === null
            ? null
            : Math.max(1, Math.round(lesson.durationSeconds / 60)),
        xp: null,
        url: lesson.url,
        completedOn: null,
        group: lesson.group,
      })),
    })),
  }));
}
