import { formatCount } from "@/lib/format-count";
import { formatDurationSeconds } from "@/lib/format-duration-seconds";

type TTotals = {
  modules?: number;
  lessons: number;
  videoDurationSeconds: number;
  videosWithoutDuration?: number;
};

/** "3 módulos · 7 aulas · 36 min · 1 vídeo sem duração", as one string. */
export function describeTotals({
  modules,
  lessons,
  videoDurationSeconds,
  videosWithoutDuration = 0,
}: TTotals): string {
  return [
    modules === undefined ? null : formatCount(modules, "módulo", "módulos"),
    formatCount(lessons, "aula", "aulas"),
    formatDurationSeconds(videoDurationSeconds),
    videosWithoutDuration > 0
      ? formatCount(
          videosWithoutDuration,
          "vídeo sem duração",
          "vídeos sem duração",
        )
      : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}
