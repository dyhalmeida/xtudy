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
  return LEVELS.flatMap((level) => {
    // One pass over the level's changes, whatever their kind.
    const byKind = new Map<ChangeKind, TCourseChangeGroup>();
    for (const item of changes[level]) {
      const group = byKind.get(item.kind) ?? {
        level,
        kind: item.kind,
        items: [],
        count: 0,
      };
      group.count += 1;
      if (group.items.length < listed) group.items.push(item);
      byKind.set(item.kind, group);
    }
    return KINDS.flatMap((kind) => byKind.get(kind) ?? []);
  });
}
