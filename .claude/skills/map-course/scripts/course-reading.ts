import { z } from "zod";
import {
  type CourseMap,
  type CourseMapLesson,
  type CourseMapModule,
  type CourseMapSection,
  formatCourseMapPath,
  validateCourseMap,
} from "../../../../src/lib/course-map/schema.ts";

/**
 * A Course Reading is what a platform's in-page reader returns: the structure
 * it read, in platform order, beside the totals the platform itself declares.
 * It is the same for every platform, so one builder turns any of them into a
 * Course Map and refuses to write a map that would be silently incomplete.
 *
 * Every object is strict, like the Course Map: a reader that returns a field
 * outside this allowlist (a token, a playback link, lesson text) is refused.
 */

const text = z.string().trim().min(1);

const readingLesson = z.strictObject({
  sourceId: text,
  title: text,
  /** `video`, `text`, `link` or `quiz`; anything else stops the build. */
  type: text,
  /** The platform's own type, reported when `type` is not one of ours. */
  rawType: z.string().optional(),
  /** Seconds, or `mm:ss` / `h:mm:ss`. Kept only for videos; empty is unknown. */
  duration: z.union([z.number().int().nonnegative(), z.string()]).optional(),
  url: z.string().optional(),
  group: z.string().optional(),
});

const readingModule = z.strictObject({
  sourceId: text,
  title: text,
  expectedLessons: z.number().int().nonnegative().optional(),
  lessons: z.array(readingLesson),
});

const readingSection = z.strictObject({
  sourceId: text,
  title: text,
  /** The platform's status, e.g. `under_construction`. */
  status: z.string().optional(),
  expectedModules: z.number().int().nonnegative().optional(),
  expectedLessons: z.number().int().nonnegative().optional(),
  modules: z.array(readingModule),
});

const courseReading = z.strictObject({
  readingVersion: z.literal(1),
  platform: text,
  course: z.strictObject({ sourceId: text, title: text, url: text }),
  sections: z.array(readingSection).optional(),
  modules: z.array(readingModule).optional(),
  /** Sections the reader knows about but did not read, e.g. not selected. */
  unreadSections: z
    .array(z.strictObject({ sourceId: text, title: text }))
    .optional(),
  /** What the reader could not read. Any entry stops the build. */
  problems: z.array(z.string()).optional(),
});

export type CourseReading = z.infer<typeof courseReading>;
type ReadingModule = z.infer<typeof readingModule>;
type ReadingLesson = z.infer<typeof readingLesson>;

export type BuildOptions = {
  /** Section ids to keep. Leaving any section out makes the map partial. */
  sections?: string[];
};

export type BuildTotals = {
  sections: number;
  modules: number;
  lessons: number;
  /** Titles of kept sections the platform marks as under construction. */
  sectionsUnderConstruction: string[];
};

export type BuildResult =
  | { ok: true; map: CourseMap; totals: BuildTotals; warnings: string[] }
  | { ok: false; problems: string[] };

const LESSON_TYPES = new Set(["video", "text", "link", "quiz"]);
const UNDER_CONSTRUCTION = "under_construction";

export function buildCourseMap(
  input: unknown,
  options: BuildOptions = {},
): BuildResult {
  const parsed = courseReading.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.map(
        (issue) =>
          `The reading is malformed at ${formatCourseMapPath(
            issue.path.map((segment) =>
              typeof segment === "number" ? segment : String(segment),
            ),
          )}: ${issue.message}`,
      ),
    };
  }
  const reading = parsed.data;
  const problems = [...(reading.problems ?? [])];
  const warnings: string[] = [];

  if (reading.sections && reading.modules) {
    problems.push("The reading has both sections and top-level modules");
  }
  if (!reading.sections && !reading.modules) {
    problems.push("The reading has neither sections nor modules");
  }

  const selected = options.sections;
  const allSections = reading.sections ?? [];
  for (const id of selected ?? []) {
    if (!allSections.some((section) => section.sourceId === id)) {
      problems.push(`Section "${id}" was selected but is not in the reading`);
    }
  }
  const keptSections = selected
    ? allSections.filter((section) => selected.includes(section.sourceId))
    : allSections;

  const modules: CourseMapModule[] = [];
  const sections: CourseMapSection[] = [];
  const sectionOfModule = new Map<string, string>();
  const sectionsUnderConstruction: string[] = [];

  /** Adds a Module to the map; `false` when it was left out. */
  const addModule = (item: ReadingModule): boolean => {
    if (item.lessons.length === 0 && item.expectedLessons === 0) {
      // Nothing to complete yet, and the schema needs at least one Lesson.
      warnings.push(
        `Module "${item.title}" (${item.sourceId}) has no lessons yet and was left out`,
      );
      return false;
    }
    problems.push(...checkModule(item));
    modules.push({
      sourceId: item.sourceId,
      title: item.title,
      lessons: item.lessons.map(toLesson),
    });
    return true;
  };

  for (const section of keptSections) {
    const label = `Section "${section.title}" (${section.sourceId})`;
    const moduleCount = section.modules.length;
    const lessonCount = section.modules.reduce(
      (sum, item) => sum + item.lessons.length,
      0,
    );
    if (
      section.expectedModules !== undefined &&
      section.expectedModules !== moduleCount
    ) {
      problems.push(
        `${label} has ${plural(moduleCount, "module")}, but the platform declares ${section.expectedModules}`,
      );
    }
    if (
      section.expectedLessons !== undefined &&
      section.expectedLessons !== lessonCount
    ) {
      problems.push(
        `${label} has ${plural(lessonCount, "lesson")}, but the platform declares ${section.expectedLessons}`,
      );
    }
    if (section.status === UNDER_CONSTRUCTION) {
      sectionsUnderConstruction.push(section.title);
    }

    const moduleIds: string[] = [];
    for (const item of section.modules) {
      const owner = sectionOfModule.get(item.sourceId);
      if (owner !== undefined) {
        problems.push(
          `Module "${item.title}" (${item.sourceId}) belongs to sections ${owner} and "${section.title}" (${section.sourceId})`,
        );
        continue;
      }
      sectionOfModule.set(
        item.sourceId,
        `"${section.title}" (${section.sourceId})`,
      );
      if (addModule(item)) {
        moduleIds.push(item.sourceId);
      }
    }

    if (moduleIds.length === 0) {
      warnings.push(`${label} has no modules yet and was left out`);
      continue;
    }
    sections.push({
      sourceId: section.sourceId,
      title: section.title,
      moduleIds,
    });
  }

  for (const item of reading.modules ?? []) {
    addModule(item);
  }

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  const leftOut =
    (reading.unreadSections?.length ?? 0) > 0 ||
    keptSections.length < allSections.length;
  const map = {
    schemaVersion: 1,
    completeness: leftOut ? "partial" : "complete",
    course: reading.course,
    ...(reading.sections ? { sections } : {}),
    modules,
  };

  const validation = validateCourseMap(map);
  if (!validation.success) {
    return {
      ok: false,
      problems: validation.issues.map(
        (issue) =>
          `The Course Map would be invalid at ${formatCourseMapPath(issue.path)}: ${issue.message}`,
      ),
    };
  }

  return {
    ok: true,
    map: validation.data,
    totals: {
      sections: sections.length,
      modules: modules.length,
      lessons: modules.reduce((sum, item) => sum + item.lessons.length, 0),
      sectionsUnderConstruction,
    },
    warnings,
  };
}

function checkModule(item: ReadingModule): string[] {
  const label = `Module "${item.title}" (${item.sourceId})`;
  const problems: string[] = [];
  if (item.lessons.length === 0) {
    problems.push(`${label} has no lessons`);
  } else if (
    item.expectedLessons !== undefined &&
    item.expectedLessons !== item.lessons.length
  ) {
    problems.push(
      `${label} has ${plural(item.lessons.length, "lesson")}, but the platform declares ${item.expectedLessons}`,
    );
  }

  for (const lesson of item.lessons) {
    const where = `Lesson "${lesson.title}" (${lesson.sourceId}) in module "${item.title}" (${item.sourceId})`;
    if (!LESSON_TYPES.has(lesson.type)) {
      problems.push(
        `${where} has a type the skill does not know: ${lesson.rawType ?? lesson.type}`,
      );
    }
    if (!lesson.url?.trim()) {
      problems.push(`${where} has no link`);
    }
    if (
      lesson.type === "video" &&
      lesson.duration !== undefined &&
      String(lesson.duration).trim() !== "" &&
      parseDuration(lesson.duration) === null
    ) {
      problems.push(
        `${where} has a duration the skill cannot read: ${lesson.duration}`,
      );
    }
  }
  return problems;
}

function toLesson(lesson: ReadingLesson): CourseMapLesson {
  const base = {
    sourceId: lesson.sourceId,
    title: lesson.title,
    url: lesson.url ?? "",
    ...(lesson.group?.trim() ? { group: lesson.group } : {}),
  };
  if (lesson.type !== "video") {
    // Texts, links and quizzes carry no duration, whatever the source says.
    return { ...base, type: lesson.type as "text" | "link" | "quiz" };
  }
  const seconds =
    lesson.duration === undefined ? null : parseDuration(lesson.duration);
  return {
    ...base,
    type: "video",
    ...(seconds ? { durationSeconds: seconds } : {}),
  };
}

/** Seconds from a number, `ss`, `mm:ss` or `h:mm:ss`; `null` when unreadable. */
function parseDuration(value: number | string): number | null {
  if (typeof value === "number") {
    return value;
  }
  if (/^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  const match = /^(?:(\d+):)?(\d+):([0-5]\d)$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const [, hours = "0", minutes, seconds] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
