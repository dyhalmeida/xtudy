// Checks a Course Map file against the shared schema and prints its totals.
// Usage: pnpm course-map:check <file>
import { readFileSync } from "node:fs";
import {
  formatCourseMapPath,
  validateCourseMap,
} from "../src/lib/course-map/schema.ts";
import { summarizeCourseMap } from "../src/lib/course-map/summary.ts";

// Thrown to stop the check with a message for stderr. The process then ends
// on its own with exit code 1, so piped output is never cut short.
class CheckFailure extends Error {}

function fail(message: string): never {
  throw new CheckFailure(message);
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}h ${minutes}m ${seconds}s`
    : `${minutes}m ${seconds}s`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function check(file: string | undefined): string {
  if (!file) {
    fail("Usage: pnpm course-map:check <file>");
  }

  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    fail(
      `Cannot read ${file}: ${error instanceof Error ? error.message : error}`,
    );
  }

  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch (error) {
    fail(
      `${file} is not valid JSON: ${error instanceof Error ? error.message : error}`,
    );
  }

  const result = validateCourseMap(input);
  if (!result.success) {
    const lines = result.issues.map(
      (issue) =>
        `  ${formatCourseMapPath(issue.path)}: ${issue.message} [${issue.code}]`,
    );
    fail(
      [
        `Course Map is invalid (${plural(result.issues.length, "error")}):`,
        ...lines,
      ].join("\n"),
    );
  }

  const summary = summarizeCourseMap(result.data);
  const { video, text: texts, link, quiz } = summary.lessonsByType;
  const lines = [
    `Course Map is valid: ${summary.title}`,
    `  Completeness: ${summary.completeness}`,
    `  Sections: ${summary.sections}`,
    `  Modules: ${summary.modules}`,
    `  Lessons: ${summary.lessons} (${video} video, ${texts} text, ${link} link, ${quiz} quiz)`,
    `  Video duration: ${formatDuration(summary.videoDurationSeconds)}`,
  ];

  if (summary.videosWithoutDuration.length > 0) {
    lines.push(
      "",
      `Warning: ${plural(summary.videosWithoutDuration.length, "video")} without a duration (fixed XP):`,
      ...summary.videosWithoutDuration.map(
        (videoLesson) =>
          `  ${formatCourseMapPath(videoLesson.path)} "${videoLesson.title}" (${videoLesson.sourceId})`,
      ),
    );
  }

  return lines.join("\n");
}

try {
  console.log(check(process.argv[2]));
} catch (error) {
  if (!(error instanceof CheckFailure)) {
    throw error;
  }
  console.error(error.message);
  process.exitCode = 1;
}
