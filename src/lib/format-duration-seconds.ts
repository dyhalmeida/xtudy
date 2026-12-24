import { formatStudyTime } from "@/lib/format-study-time";

/** Formats a duration in seconds like Study Time, rounded to the minute. */
export function formatDurationSeconds(seconds: number): string {
  return formatStudyTime(Math.round(seconds / 60));
}
