// Turns a Course Reading into a Course Map file, or writes nothing and lists
// what could not be read.
//
// Usage:
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
//     .claude/skills/map-course/scripts/build-course-map.ts \
//     <reading.json> <output.course-map.json> [--sections <id>,<id>]
import { readFileSync, writeFileSync } from "node:fs";
import { buildCourseMap } from "./course-reading.ts";

class BuildFailure extends Error {}

function fail(message: string): never {
  throw new BuildFailure(message);
}

function parseArguments(args: string[]) {
  const positional: string[] = [];
  let sections: string[] | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--sections") {
      const value = args[index + 1];
      if (!value) {
        fail("--sections needs a comma-separated list of section ids");
      }
      sections = value
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
      if (sections.length === 0) {
        fail("--sections needs a comma-separated list of section ids");
      }
      index += 1;
      continue;
    }
    positional.push(arg);
  }
  const [input, output] = positional;
  if (!input || !output || positional.length > 2) {
    fail(
      "Usage: build-course-map.ts <reading.json> <output.course-map.json> [--sections <id>,<id>]",
    );
  }
  return { input, output, sections };
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function build(args: string[]): string {
  const { input, output, sections } = parseArguments(args);

  let reading: unknown;
  try {
    reading = JSON.parse(readFileSync(input, "utf8"));
  } catch (error) {
    fail(
      `Cannot read ${input}: ${error instanceof Error ? error.message : error}`,
    );
  }

  const result = buildCourseMap(reading, { sections });
  if (!result.ok) {
    fail(
      [
        `No Course Map was written. The skill could not read ${result.problems.length === 1 ? "this" : "these"}:`,
        ...result.problems.map((problem) => `  - ${problem}`),
      ].join("\n"),
    );
  }

  writeFileSync(output, `${JSON.stringify(result.map, null, 2)}\n`);

  const { totals, warnings } = result;
  const lines = [
    `Wrote a ${result.map.completeness} Course Map to ${output}`,
    `  ${[
      plural(totals.sections, "section"),
      plural(totals.modules, "module"),
      plural(totals.lessons, "lesson"),
    ].join(", ")}`,
  ];
  if (totals.sectionsUnderConstruction.length > 0) {
    lines.push(
      `  Under construction: ${totals.sectionsUnderConstruction.join("; ")}`,
    );
  }
  for (const warning of warnings) {
    lines.push(`  Warning: ${warning}`);
  }
  return lines.join("\n");
}

try {
  console.log(build(process.argv.slice(2)));
} catch (error) {
  if (!(error instanceof BuildFailure)) {
    throw error;
  }
  console.error(error.message);
  process.exitCode = 1;
}
