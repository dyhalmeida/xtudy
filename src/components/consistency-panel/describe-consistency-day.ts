import { formatLongDay } from "@/lib/calendar-day";
import { formatStudyTime } from "@/lib/format-study-time";

import type { TConsistencyCell } from "./consistency-panel.types";

/** What a day holds, in words: "45 min de estudo", "dia de descanso agendado". */
export function describeDayValue(cell: TConsistencyCell): string {
  if (cell.isStudyDay) return `${formatStudyTime(cell.studyMinutes)} de estudo`;
  if (cell.isRestDay) {
    return cell.isFuture ? "dia de descanso agendado" : "dia de descanso";
  }
  return "sem estudo";
}

/** The full accessible name of a day: "ter., 22 de dez. de 2026: 45 min de estudo". */
export function describeConsistencyDay(cell: TConsistencyCell): string {
  const today = cell.isToday ? " (hoje)" : "";
  return `${formatLongDay(cell.date)}: ${describeDayValue(cell)}${today}`;
}
