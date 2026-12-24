const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Calendar days travel as `YYYY-MM-DD` strings. They are read as UTC midnight,
 * so adding days or formatting them never depends on the runtime's time zone.
 */
export function parseCalendarDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function toCalendarDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const CALENDAR_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day written as `YYYY-MM-DD`, such as user input. */
export function isCalendarDay(value: string): boolean {
  if (!CALENDAR_DAY_PATTERN.test(value)) return false;
  const date = parseCalendarDay(value);
  return !Number.isNaN(date.getTime()) && toCalendarDay(date) === value;
}

export function addDays(day: string, amount: number): string {
  return toCalendarDay(
    new Date(parseCalendarDay(day).getTime() + amount * DAY_MS),
  );
}

/** 0 is Sunday, as in Brazilian calendars. */
export function weekdayOf(day: string): number {
  return parseCalendarDay(day).getUTCDay();
}

const longDay = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const shortDay = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const monthName = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  timeZone: "UTC",
});

/** "ter., 22 de dez. de 2026" */
export function formatLongDay(day: string): string {
  return longDay.format(parseCalendarDay(day));
}

/** "22 de dez." */
export function formatShortDay(day: string): string {
  return shortDay.format(parseCalendarDay(day));
}

/** "dez." */
export function formatMonth(day: string): string {
  return monthName.format(parseCalendarDay(day));
}
