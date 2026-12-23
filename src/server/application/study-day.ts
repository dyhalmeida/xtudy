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
