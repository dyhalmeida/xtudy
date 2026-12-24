import { z } from "zod";

/**
 * Course Map format, shared by the mapping skill and the app.
 *
 * Every object is strict: a field that is not declared here is rejected, so
 * the schema is also the allowlist of what may be stored (ADR 0004).
 *
 * - `completeness` says whether the map lists the whole Course or only some of
 *   its Modules. A Module in a map is always whole, even in a partial map.
 * - Modules are listed in order. Optional sections group them by identifier,
 *   and when there are sections every Module belongs to exactly one.
 * - Every item carries its `sourceId` from the original platform, unique among
 *   items of its kind. Lessons link to the host of the Course `url`, which also
 *   bars playback and CDN links.
 * - Only video Lessons carry a duration, in seconds, and it may be unknown.
 *
 * This module must stay free of Node-only imports: the app imports it too.
 */

export const COURSE_MAP_SCHEMA_VERSION = 1;

/** A video longer than this is taken as a mistake. Keeps sums within 32 bits. */
export const MAX_VIDEO_DURATION_SECONDS = 24 * 60 * 60;

/** PostgreSQL text cannot hold NUL, so a map with one could never be saved. */
const withoutNul = (value: string): boolean => !value.includes("\u0000");
const NUL_REFUSAL = {
  message: "Text must not contain a NUL character",
  params: { rule: "nul_character" },
};

const sourceId = z.string().trim().min(1).refine(withoutNul, NUL_REFUSAL);
const title = z.string().trim().min(1).refine(withoutNul, NUL_REFUSAL);
const url = z
  .url({ protocol: /^https$/ })
  .refine(withoutNul, NUL_REFUSAL)
  .refine((value) => {
    if (!URL.canParse(value)) {
      return true; // Already reported by z.url().
    }
    const { username, password } = new URL(value);
    return username === "" && password === "";
  }, "Links must not carry credentials");

const lessonBase = {
  sourceId,
  title,
  url,
  group: title.optional(),
};

const videoLesson = z.strictObject({
  ...lessonBase,
  type: z.literal("video"),
  durationSeconds: z
    .number()
    .int()
    .positive()
    .max(MAX_VIDEO_DURATION_SECONDS)
    .optional(),
});

const textLesson = z.strictObject({ ...lessonBase, type: z.literal("text") });
const linkLesson = z.strictObject({ ...lessonBase, type: z.literal("link") });
const quizLesson = z.strictObject({ ...lessonBase, type: z.literal("quiz") });

const lesson = z.discriminatedUnion("type", [
  videoLesson,
  textLesson,
  linkLesson,
  quizLesson,
]);

const courseModule = z.strictObject({
  sourceId,
  title,
  lessons: z.array(lesson).min(1),
});

const section = z.strictObject({
  sourceId,
  title,
  moduleIds: z.array(sourceId).min(1),
});

const course = z.strictObject({
  sourceId,
  title,
  url,
});

/** Codes of the rules that span several items, beyond Zod's own codes. */
const COURSE_MAP_RULE_CODES = [
  "duplicate_id",
  "foreign_host",
  "unknown_module",
  "module_without_section",
  "nul_character",
] as const;

export type CourseMapRuleCode = (typeof COURSE_MAP_RULE_CODES)[number];

export const courseMapSchema = z
  .strictObject({
    schemaVersion: z.literal(COURSE_MAP_SCHEMA_VERSION),
    completeness: z.enum(["complete", "partial"]),
    course,
    sections: z.array(section).min(1).optional(),
    modules: z.array(courseModule).min(1),
  })
  .superRefine((map, ctx) => {
    const report = (
      rule: CourseMapRuleCode,
      path: (string | number)[],
      message: string,
    ): void => {
      ctx.addIssue({ code: "custom", path, message, params: { rule } });
    };

    // Earlier issues may leave parts of the map malformed, so every rule
    // below guards its own inputs and reports what it can still check.
    const modules = Array.isArray(map.modules) ? map.modules : [];
    const sections = Array.isArray(map.sections) ? map.sections : [];
    const platformHost = hostOf(map.course?.url);

    const sectionIds = new Set<string>();
    sections.forEach((item, index) => {
      if (sectionIds.has(item.sourceId)) {
        report(
          "duplicate_id",
          ["sections", index, "sourceId"],
          `Section "${item.sourceId}" appears more than once`,
        );
      }
      sectionIds.add(item.sourceId);
    });

    const moduleIds = new Set<string>();
    const lessonIds = new Set<string>();
    modules.forEach((item, moduleIndex) => {
      if (moduleIds.has(item.sourceId)) {
        report(
          "duplicate_id",
          ["modules", moduleIndex, "sourceId"],
          `Module "${item.sourceId}" appears more than once`,
        );
      }
      moduleIds.add(item.sourceId);

      const lessons = Array.isArray(item.lessons) ? item.lessons : [];
      lessons.forEach((lesson, lessonIndex) => {
        const path = ["modules", moduleIndex, "lessons", lessonIndex];
        if (lessonIds.has(lesson.sourceId)) {
          report(
            "duplicate_id",
            [...path, "sourceId"],
            `Lesson "${lesson.sourceId}" appears more than once`,
          );
        }
        lessonIds.add(lesson.sourceId);

        const lessonHost = hostOf(lesson.url);
        if (platformHost && lessonHost && lessonHost !== platformHost) {
          report(
            "foreign_host",
            [...path, "url"],
            `Lesson links must point to the original platform (${platformHost}), not ${lessonHost}`,
          );
        }
      });
    });

    if (sections.length === 0) {
      return;
    }

    const sectionOfModule = new Map<string, string>();
    sections.forEach((item, sectionIndex) => {
      const ids = Array.isArray(item.moduleIds) ? item.moduleIds : [];
      ids.forEach((moduleId, index) => {
        const path = ["sections", sectionIndex, "moduleIds", index];
        if (!moduleIds.has(moduleId)) {
          report(
            "unknown_module",
            path,
            `Module "${moduleId}" is not in the map`,
          );
          return;
        }
        const firstSection = sectionOfModule.get(moduleId);
        if (firstSection === undefined) {
          sectionOfModule.set(moduleId, item.sourceId);
          return;
        }
        report(
          "duplicate_id",
          path,
          firstSection === item.sourceId
            ? `Module "${moduleId}" is listed more than once in section "${item.sourceId}"`
            : `Module "${moduleId}" belongs to sections "${firstSection}" and "${item.sourceId}"`,
        );
      });
    });

    modules.forEach((item, index) => {
      if (!sectionOfModule.has(item.sourceId)) {
        report(
          "module_without_section",
          ["modules", index],
          `Module "${item.sourceId}" belongs to no section`,
        );
      }
    });
  });

function hostOf(value: unknown): string | undefined {
  if (typeof value !== "string" || !URL.canParse(value)) {
    return undefined;
  }
  return new URL(value).host; // Includes the port, so another port is another host.
}

export type CourseMap = z.infer<typeof courseMapSchema>;
export type CourseMapModule = CourseMap["modules"][number];
export type CourseMapSection = NonNullable<CourseMap["sections"]>[number];
export type CourseMapLesson = CourseMapModule["lessons"][number];
export type LessonType = CourseMapLesson["type"];

export type CourseMapIssue = {
  /** Location of the offending value, e.g. `["modules", 1, "lessons", 0, "url"]`. */
  path: (string | number)[];
  /** Stable machine-readable code, for translating the message in the interface. */
  code: CourseMapRuleCode | z.core.$ZodIssueCode;
  /** English description for developers and the mapping skill. */
  message: string;
};

export type CourseMapValidation =
  | { success: true; data: CourseMap }
  | { success: false; issues: CourseMapIssue[] };

export function validateCourseMap(input: unknown): CourseMapValidation {
  const result = courseMapSchema.safeParse(input);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return {
    success: false,
    issues: result.error.issues.map((issue) => ({
      path: issue.path.map((segment) =>
        typeof segment === "number" ? segment : String(segment),
      ),
      code: ruleOf(issue) ?? issue.code,
      message: issue.message,
    })),
  };
}

function ruleOf(issue: z.core.$ZodIssue): CourseMapRuleCode | undefined {
  if (issue.code !== "custom") {
    return undefined;
  }
  const rule: unknown = issue.params?.rule;
  return COURSE_MAP_RULE_CODES.find((code) => code === rule);
}

/** Formats an issue path for people, e.g. `modules[1].lessons[0].url`. */
export function formatCourseMapPath(path: CourseMapIssue["path"]): string {
  if (path.length === 0) {
    return "(root)";
  }
  return path
    .map((segment, index) => {
      if (typeof segment === "number") {
        return `[${segment}]`;
      }
      return index === 0 ? segment : `.${segment}`;
    })
    .join("");
}
