import type { LessonType } from "@/lib/course-map/schema";
import { formatCount } from "@/lib/format-count";

const NOUNS: [LessonType, string, string][] = [
  ["video", "vídeo", "vídeos"],
  ["text", "texto", "textos"],
  ["link", "link", "links"],
  ["quiz", "questionário", "questionários"],
];

/** "120 vídeos · 8 textos": the Lesson types present, in a fixed order. */
export function formatLessonTypeCounts(
  counts: Record<LessonType, number>,
): string {
  return NOUNS.flatMap(([type, singular, plural]) =>
    counts[type] > 0 ? [formatCount(counts[type], singular, plural)] : [],
  ).join(" · ");
}
