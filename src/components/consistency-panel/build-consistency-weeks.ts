import { addDays, formatMonth, weekdayOf } from "@/lib/calendar-day";

import type {
  IConsistencyDay,
  TConsistencySlot,
  TConsistencyWeek,
} from "./consistency-panel.types";

/** First and last day of the grid: Sundays to Saturdays, ending this week. */
export function consistencyWindow(
  today: string,
  weeks: number,
): { firstDay: string; lastDay: string } {
  const lastDay = addDays(today, 6 - weekdayOf(today));
  return { firstDay: addDays(lastDay, 1 - weeks * 7), lastDay };
}

/**
 * Lays out the last `weeks` weeks up to the one holding `today`, Sunday first.
 * Days missing from `days` have no Study Time. Future days only appear when a
 * Rest Day is scheduled on them.
 */
export function buildConsistencyWeeks(
  days: IConsistencyDay[],
  today: string,
  weeks: number,
): TConsistencyWeek[] {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const { firstDay: firstSunday } = consistencyWindow(today, weeks);

  const result: TConsistencyWeek[] = [];

  for (let week = 0; week < weeks; week++) {
    const start = addDays(firstSunday, week * 7);
    const slots: TConsistencySlot[] = [];
    let monthLabel: string | null = null;

    for (let weekday = 0; weekday < 7; weekday++) {
      const date = addDays(start, weekday);
      if (date.endsWith("-01")) monthLabel = formatMonth(date);

      const day = byDate.get(date) ?? {
        date,
        studyMinutes: 0,
        isStudyDay: false,
        isRestDay: false,
      };
      const isFuture = date > today;
      if (isFuture && !day.isRestDay) {
        slots.push({ date, cell: null });
        continue;
      }
      slots.push({ date, cell: { ...day, isToday: date === today, isFuture } });
    }

    result.push({ start, monthLabel, slots });
  }

  return result;
}
