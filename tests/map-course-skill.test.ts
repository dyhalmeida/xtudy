import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildCourseMap } from "../.claude/skills/map-course/scripts/course-reading.ts";
import { validateCourseMap } from "../src/lib/course-map/schema.ts";

// A fictional reading, shaped like the output of a platform's in-page reader.
const host = "https://cursos.exemplo.test";

function lesson(sourceId: string, type: string, extra: object = {}) {
  return {
    sourceId,
    title: `Aula ${sourceId}`,
    type,
    url: `${host}/aulas/${sourceId}`,
    ...extra,
  };
}

function reading(overrides: object = {}) {
  return {
    readingVersion: 1,
    platform: "exemplo",
    course: {
      sourceId: "course-1",
      title: "Curso Fictício",
      url: `${host}/cursos/1`,
    },
    sections: [
      {
        sourceId: "path-a",
        title: "Trilha A",
        expectedModules: 2,
        expectedLessons: 4,
        modules: [
          {
            sourceId: "mod-1",
            title: "Módulo 1",
            expectedLessons: 3,
            lessons: [
              lesson("l1", "video", { duration: "12:34", group: "Começo" }),
              lesson("l2", "text", { duration: "00:00", group: "Começo" }),
              lesson("l3", "link", { duration: "180:00" }),
            ],
          },
          {
            sourceId: "mod-2",
            title: "Módulo 2",
            expectedLessons: 1,
            lessons: [lesson("l4", "video", { duration: "1:02:03" })],
          },
        ],
      },
      {
        sourceId: "path-b",
        title: "Trilha B",
        status: "under_construction",
        expectedModules: 1,
        expectedLessons: 2,
        modules: [
          {
            sourceId: "mod-3",
            title: "Módulo 3",
            expectedLessons: 2,
            lessons: [
              lesson("l5", "video", { duration: "00:00" }),
              lesson("l6", "quiz", { duration: "300:00" }),
            ],
          },
        ],
      },
    ],
    ...overrides,
  };
}

function problemsOf(input: unknown, options = {}): string[] {
  const result = buildCourseMap(input, options);
  if (result.ok) {
    throw new Error("Expected the reading to be refused");
  }
  return result.problems;
}

describe("buildCourseMap", () => {
  it("turns a whole reading into a complete, valid Course Map", () => {
    const result = buildCourseMap(reading());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(validateCourseMap(result.map).success).toBe(true);
    expect(result.map.completeness).toBe("complete");
    expect(result.map.course).toEqual({
      sourceId: "course-1",
      title: "Curso Fictício",
      url: `${host}/cursos/1`,
    });
    expect(result.map.sections).toEqual([
      { sourceId: "path-a", title: "Trilha A", moduleIds: ["mod-1", "mod-2"] },
      { sourceId: "path-b", title: "Trilha B", moduleIds: ["mod-3"] },
    ]);
    expect(result.map.modules.map((item) => item.sourceId)).toEqual([
      "mod-1",
      "mod-2",
      "mod-3",
    ]);
    expect(result.map.modules[0].lessons).toEqual([
      {
        sourceId: "l1",
        title: "Aula l1",
        type: "video",
        url: `${host}/aulas/l1`,
        group: "Começo",
        durationSeconds: 754,
      },
      {
        sourceId: "l2",
        title: "Aula l2",
        type: "text",
        url: `${host}/aulas/l2`,
        group: "Começo",
      },
      {
        sourceId: "l3",
        title: "Aula l3",
        type: "link",
        url: `${host}/aulas/l3`,
      },
    ]);
  });

  it("reads hour-long durations and leaves zero-length videos without one", () => {
    const result = buildCourseMap(reading());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [, second, third] = result.map.modules;
    expect(second.lessons[0]).toMatchObject({ durationSeconds: 3723 });
    expect(third.lessons[0]).not.toHaveProperty("durationSeconds");
    expect(third.lessons[1]).not.toHaveProperty("durationSeconds");
  });

  it("reads plain seconds and leaves a video with an empty duration without one", () => {
    const input = reading();
    input.sections[0].modules[0].lessons[0] = lesson("l1", "video", {
      duration: "754",
    });
    input.sections[0].modules[1].lessons[0] = lesson("l4", "video", {
      duration: " ",
    });

    const result = buildCourseMap(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.map.modules[0].lessons[0]).toMatchObject({
      durationSeconds: 754,
    });
    expect(result.map.modules[1].lessons[0]).not.toHaveProperty(
      "durationSeconds",
    );
  });

  it("reports the totals it read beside the ones the platform declared", () => {
    const result = buildCourseMap(reading());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.totals).toEqual({
      sections: 2,
      modules: 3,
      lessons: 6,
      sectionsUnderConstruction: ["Trilha B"],
    });
  });

  it("keeps only the selected sections in a partial map, with whole modules", () => {
    const result = buildCourseMap(reading(), { sections: ["path-b"] });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(validateCourseMap(result.map).success).toBe(true);
    expect(result.map.completeness).toBe("partial");
    expect(result.map.sections).toEqual([
      { sourceId: "path-b", title: "Trilha B", moduleIds: ["mod-3"] },
    ]);
    expect(result.map.modules).toHaveLength(1);
    expect(result.map.modules[0].lessons).toHaveLength(2);
  });

  it("marks a map partial when the reader skipped some sections", () => {
    const result = buildCourseMap(
      reading({ unreadSections: [{ sourceId: "path-c", title: "Trilha C" }] }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.map.completeness).toBe("partial");
  });

  it("refuses a selection that names a section the reading does not have", () => {
    expect(problemsOf(reading(), { sections: ["path-z"] })).toEqual([
      'Section "path-z" was selected but is not in the reading',
    ]);
  });

  it("maps a platform without sections to a map without sections", () => {
    const flat = reading({
      sections: undefined,
      modules: [
        {
          sourceId: "mod-1",
          title: "Módulo 1",
          expectedLessons: 1,
          lessons: [lesson("l1", "video", { duration: 90 })],
        },
      ],
    });
    const result = buildCourseMap(flat);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(validateCourseMap(result.map).success).toBe(true);
    expect(result.map).not.toHaveProperty("sections");
    expect(result.map.modules[0].lessons[0]).toMatchObject({
      durationSeconds: 90,
    });
  });

  it("stops on a lesson type it does not know", () => {
    const input = reading();
    input.sections[0].modules[1].lessons[0] = lesson("l4", "unknown", {
      rawType: "99",
    });

    expect(problemsOf(input)).toEqual([
      'Lesson "Aula l4" (l4) in module "Módulo 2" (mod-2) has a type the skill does not know: 99',
    ]);
  });

  it("stops when a module has a different number of lessons than the platform declares", () => {
    const input = reading();
    input.sections[0].modules[0].expectedLessons = 4;

    expect(problemsOf(input)).toEqual([
      'Module "Módulo 1" (mod-1) has 3 lessons, but the platform declares 4',
    ]);
  });

  it("stops when a section has a different number of modules or lessons than the platform declares", () => {
    const input = reading();
    input.sections[1].expectedModules = 2;
    input.sections[1].expectedLessons = 3;

    expect(problemsOf(input)).toEqual([
      'Section "Trilha B" (path-b) has 1 module, but the platform declares 2',
      'Section "Trilha B" (path-b) has 2 lessons, but the platform declares 3',
    ]);
  });

  it("stops when one module belongs to two sections", () => {
    const input = reading();
    input.sections[1].modules.push(input.sections[0].modules[1]);
    input.sections[1].expectedModules = 2;
    input.sections[1].expectedLessons = 3;

    expect(problemsOf(input)).toEqual([
      'Module "Módulo 2" (mod-2) belongs to sections "Trilha A" (path-a) and "Trilha B" (path-b)',
    ]);
  });

  it("stops when a lesson link could not be built", () => {
    const input = reading();
    const { url: _url, ...withoutLink } = lesson("l2", "text");
    input.sections[0].modules[0].lessons[1] = withoutLink as never;

    expect(problemsOf(input)).toEqual([
      'Lesson "Aula l2" (l2) in module "Módulo 1" (mod-1) has no link',
    ]);
  });

  it("stops when a video duration cannot be read", () => {
    const input = reading();
    input.sections[0].modules[0].lessons[0] = lesson("l1", "video", {
      duration: "doze minutos",
    });

    expect(problemsOf(input)).toEqual([
      'Lesson "Aula l1" (l1) in module "Módulo 1" (mod-1) has a duration the skill cannot read: doze minutos',
    ]);
  });

  it("stops when a module has no lessons and the platform declares none", () => {
    const input = reading();
    input.sections[1].modules[0].lessons = [];
    delete (input.sections[1].modules[0] as { expectedLessons?: number })
      .expectedLessons;
    input.sections[1].expectedLessons = 0;

    expect(problemsOf(input)).toEqual([
      'Module "Módulo 3" (mod-3) has no lessons',
    ]);
  });

  it("leaves out a module the platform declares empty, with a warning", () => {
    const input = reading();
    input.sections[0].modules[1].lessons = [];
    input.sections[0].modules[1].expectedLessons = 0;
    input.sections[0].expectedLessons = 3;

    const result = buildCourseMap(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(validateCourseMap(result.map).success).toBe(true);
    expect(result.map.sections?.[0].moduleIds).toEqual(["mod-1"]);
    expect(result.map.modules.map((item) => item.sourceId)).toEqual([
      "mod-1",
      "mod-3",
    ]);
    expect(result.warnings).toEqual([
      'Module "Módulo 2" (mod-2) has no lessons yet and was left out',
    ]);
  });

  it("passes on what the in-page reader could not read", () => {
    const input = reading({
      problems: ['Course "Módulo 9" (mod-9) answered HTTP 500'],
    });

    expect(problemsOf(input)).toEqual([
      'Course "Módulo 9" (mod-9) answered HTTP 500',
    ]);
  });

  it("refuses fields outside the reading's allowlist", () => {
    const input = reading();
    Object.assign(input.sections[0].modules[0].lessons[0], {
      video_url: "https://cdn.exemplo.test/video.m3u8",
    });

    expect(problemsOf(input)).toEqual([
      'The reading is malformed at sections[0].modules[0].lessons[0]: Unrecognized key: "video_url"',
    ]);
  });

  it("refuses a lesson link outside the platform", () => {
    const input = reading();
    input.sections[0].modules[0].lessons[0].url =
      "https://cdn.exemplo.test/l1.mp4";

    expect(problemsOf(input)).toEqual([
      "The Course Map would be invalid at modules[0].lessons[0].url: Lesson links must point to the original platform (cursos.exemplo.test), not cdn.exemplo.test",
    ]);
  });
});

describe("build-course-map command", () => {
  const workDir = mkdtempSync(path.join(tmpdir(), "map-course-skill-"));

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  function run(...args: string[]) {
    const result = spawnSync(
      process.execPath,
      [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        ".claude/skills/map-course/scripts/build-course-map.ts",
        ...args,
      ],
      { encoding: "utf8" },
    );
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  }

  function check(file: string) {
    return spawnSync("pnpm", ["--silent", "course-map:check", file], {
      encoding: "utf8",
    });
  }

  it("writes a map that passes course-map:check", () => {
    const input = path.join(workDir, "whole.reading.json");
    const output = path.join(workDir, "whole.course-map.json");
    writeFileSync(input, JSON.stringify(reading()));

    const { status, stdout, stderr } = run(input, output);

    expect(stderr).toBe("");
    expect(status).toBe(0);
    expect(stdout).toContain("Wrote a complete Course Map");
    expect(stdout).toContain("3 modules, 6 lessons");
    expect(stdout).toContain("Under construction: Trilha B");
    expect(check(output).status).toBe(0);
  });

  it("writes a partial map for selected sections", () => {
    const input = path.join(workDir, "partial.reading.json");
    const output = path.join(workDir, "partial.course-map.json");
    writeFileSync(input, JSON.stringify(reading()));

    const { status, stdout } = run(input, output, "--sections", "path-a");

    expect(status).toBe(0);
    expect(stdout).toContain("Wrote a partial Course Map");
    const checked = check(output);
    expect(checked.status).toBe(0);
    expect(checked.stdout).toContain("Completeness: partial");
    expect(checked.stdout).toContain("Sections: 1");
  });

  it("refuses a section selection with no ids", () => {
    const input = path.join(workDir, "empty-selection.reading.json");
    const output = path.join(workDir, "empty-selection.course-map.json");
    writeFileSync(input, JSON.stringify(reading()));

    const { status, stderr } = run(input, output, "--sections", " , ");

    expect(status).toBe(1);
    expect(stderr).toContain("--sections needs a comma-separated list");
    expect(existsSync(output)).toBe(false);
  });

  it("writes nothing and lists the problems when the reading is incomplete", () => {
    const input = path.join(workDir, "broken.reading.json");
    const output = path.join(workDir, "broken.course-map.json");
    const broken = reading();
    broken.sections[0].modules[0].expectedLessons = 4;
    writeFileSync(input, JSON.stringify(broken));

    const { status, stderr } = run(input, output);

    expect(status).toBe(1);
    expect(stderr).toContain("No Course Map was written");
    expect(stderr).toContain(
      'Module "Módulo 1" (mod-1) has 3 lessons, but the platform declares 4',
    );
    expect(existsSync(output)).toBe(false);
  });
});
