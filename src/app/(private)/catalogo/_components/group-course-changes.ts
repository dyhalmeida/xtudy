import type {
  ChangeKind,
  CourseChanges,
  CourseItemChange,
} from "@/server/application/plan-course-update";

export type TChangeLevel = "sections" | "modules" | "lessons";

/** The changes of one kind to one level of a Course, cut to what is listed. */
export type TCourseChangeGroup = {
  level: TChangeLevel;
  kind: ChangeKind;
  /** The first ones, in Course order. */
  items: CourseItemChange[];
  /** How many there are in all. */
  count: number;
};

const LEVELS: TChangeLevel[] = ["sections", "modules", "lessons"];
const KINDS: ChangeKind[] = [
  "added",
  "changed",
  "restored",
  "archived",
  "removed",
];

/**
 * Groups a re-import's changes by level and kind, leaving out empty groups,
 * and keeps at most `listed` items in each. A Course with thousands of
 * Lessons can change all of them, and only what the screen lists needs to
 * reach the browser.
 */
export function groupCourseChanges(
  changes: CourseChanges,
  listed: number,
): TCourseChangeGroup[] {
  return LEVELS.flatMap((level) =>
    KINDS.flatMap((kind) => {
      const all = changes[level].filter((item) => item.kind === kind);
      if (all.length === 0) return [];
      return [{ level, kind, items: all.slice(0, listed), count: all.length }];
    }),
  );
}
