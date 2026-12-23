import { addDays } from "@/lib/calendar-day";

/** Days change at midnight in this time zone, for every Learner. */
export const STUDY_TIME_ZONE = "America/Sao_Paulo";

const calendarDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: STUDY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The calendar day of an instant in São Paulo, as `YYYY-MM-DD`. */
export function studyDayOf(instant: Date): string {
  return calendarDate.format(instant);
}

/**
 * The Study Days a Lesson can be completed for at an instant: today and
 * yesterday in São Paulo, in that order.
 */
export function completableStudyDays(now: Date): string[] {
  const today = studyDayOf(now);
  return [today, addDays(today, -1)];
}
