/** Formats minutes the way the interface shows Study Time: "45 min", "2h15", "3h". */
export function formatStudyTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `${hours}h`;

  return `${hours}h${String(rest).padStart(2, "0")}`;
}
