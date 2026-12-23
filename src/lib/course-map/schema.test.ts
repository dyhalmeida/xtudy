import { describe, expect, it } from "vitest";
import sample from "../../../tests/fixtures/course-maps/fictional.course-map.json";
import { type CourseMapIssue, validateCourseMap } from "./schema";

// A deep, mutable copy of the fictional sample map, to break one rule at a time.
function sampleMap() {
  return JSON.parse(JSON.stringify(sample));
}

function issuesOf(input: unknown): CourseMapIssue[] {
  const result = validateCourseMap(input);
  if (result.success) {
    throw new Error("Expected the Course Map to be rejected");
  }
  return result.issues;
}

describe("validateCourseMap", () => {
  it("accepts the fictional sample map", () => {
    const result = validateCourseMap(sampleMap());

    expect(result.success).toBe(true);
  });

  it("accepts a partial map without sections", () => {
    const map = sampleMap();
    map.completeness = "partial";
    delete map.sections;
    map.modules = [map.modules[1]];

    expect(validateCourseMap(map).success).toBe(true);
  });

  it("rejects a map from another schema version", () => {
    const map = sampleMap();
    map.schemaVersion = 2;

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({ path: ["schemaVersion"] }),
    ]);
  });

  it("rejects a map that does not say whether it is complete or partial", () => {
    const map = sampleMap();
    delete map.completeness;

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({ path: ["completeness"] }),
    ]);
  });

  it("rejects a lesson type outside video, text, link and quiz", () => {
    const map = sampleMap();
    map.modules[0].lessons[2].type = "attachment";

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({ path: ["modules", 0, "lessons", 2, "type"] }),
    ]);
  });

  it.each(["text", "link", "quiz"])(
    "rejects a duration on a %s lesson",
    (type) => {
      const map = sampleMap();
      map.modules[0].lessons[0].type = type;

      expect(issuesOf(map)).toEqual([
        expect.objectContaining({
          path: ["modules", 0, "lessons", 0],
          code: "unrecognized_keys",
        }),
      ]);
    },
  );

  it("rejects a video duration that is not a positive whole number of seconds", () => {
    const map = sampleMap();
    map.modules[0].lessons[0].durationSeconds = 12.5;

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({
        path: ["modules", 0, "lessons", 0, "durationSeconds"],
      }),
    ]);
  });

  it("accepts a video of 24 hours and rejects a longer one", () => {
    const longest = sampleMap();
    longest.modules[0].lessons[0].durationSeconds = 86_400;
    const tooLong = sampleMap();
    tooLong.modules[0].lessons[0].durationSeconds = 86_401;

    expect(validateCourseMap(longest).success).toBe(true);
    expect(issuesOf(tooLong)).toEqual([
      expect.objectContaining({
        path: ["modules", 0, "lessons", 0, "durationSeconds"],
        code: "too_big",
      }),
    ]);
  });

  it("rejects a NUL character in any text, which PostgreSQL cannot store", () => {
    const map = sampleMap();
    map.course.title = "Curso\u0000";
    map.course.url = "https://cursos.exemplo.test/a\u0000b";
    map.sections[0].sourceId = "\u0000sec";
    map.modules[0].title = "Mó\u0000dulo";
    map.modules[0].lessons[0].group = "Gru\u0000po";
    map.modules[0].lessons[0].url = "https://cursos.exemplo.test/x\u0000";

    expect(issuesOf(map).map((issue) => [issue.code, issue.path])).toEqual(
      expect.arrayContaining([
        ["nul_character", ["course", "title"]],
        ["nul_character", ["course", "url"]],
        ["nul_character", ["sections", 0, "sourceId"]],
        ["nul_character", ["modules", 0, "title"]],
        ["nul_character", ["modules", 0, "lessons", 0, "group"]],
        ["nul_character", ["modules", 0, "lessons", 0, "url"]],
      ]),
    );
  });

  it("rejects unknown fields wherever they appear", () => {
    const map = sampleMap();
    map.accessToken = "secret";
    map.course.instructor = "Someone";
    map.sections[0].description = "About it";
    map.modules[2].lessons[0].playbackUrl = "https://cdn.example.test/v.m3u8";

    expect(issuesOf(map).map((issue) => [issue.code, issue.path])).toEqual(
      expect.arrayContaining([
        ["unrecognized_keys", []],
        ["unrecognized_keys", ["course"]],
        ["unrecognized_keys", ["sections", 0]],
        ["unrecognized_keys", ["modules", 2, "lessons", 0]],
      ]),
    );
  });

  it("rejects a lesson linked outside the original platform", () => {
    const map = sampleMap();
    map.modules[1].lessons[0].url = "https://player.video.test/embed/123";

    expect(issuesOf(map)).toEqual([
      {
        path: ["modules", 1, "lessons", 0, "url"],
        code: "foreign_host",
        message: expect.stringContaining("cursos.exemplo.test"),
      },
    ]);
  });

  it("rejects a lesson on the platform's host name but another port", () => {
    const map = sampleMap();
    map.modules[1].lessons[0].url = "https://cursos.exemplo.test:8443/v/1";

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({
        path: ["modules", 1, "lessons", 0, "url"],
        code: "foreign_host",
      }),
    ]);
  });

  it.each([
    ["an insecure link", "http://cursos.exemplo.test/astronomia/aulas/x"],
    ["a link with credentials", "https://me:pw@cursos.exemplo.test/aulas/x"],
    ["a relative link", "/astronomia/aulas/x"],
  ])("rejects %s", (_label, url) => {
    const map = sampleMap();
    map.modules[1].lessons[0].url = url;

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({ path: ["modules", 1, "lessons", 0, "url"] }),
    ]);
  });

  it("rejects a lesson identifier used twice in the course", () => {
    const map = sampleMap();
    map.modules[2].lessons[1].sourceId = "les-welcome";

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({
        path: ["modules", 2, "lessons", 1, "sourceId"],
        code: "duplicate_id",
      }),
    ]);
  });

  it("rejects a module identifier used twice", () => {
    const map = sampleMap();
    map.modules[1].sourceId = "mod-sky";
    map.sections[0].moduleIds = ["mod-sky"];

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({
        path: ["modules", 1, "sourceId"],
        code: "duplicate_id",
      }),
    ]);
  });

  it("rejects a section identifier used twice", () => {
    const map = sampleMap();
    map.sections[1].sourceId = "path-basics";

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({
        path: ["sections", 1, "sourceId"],
        code: "duplicate_id",
      }),
    ]);
  });

  it("rejects a section that points to a module missing from the map", () => {
    const map = sampleMap();
    map.sections[1].moduleIds = ["mod-night", "mod-ghost"];

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({
        path: ["sections", 1, "moduleIds", 1],
        code: "unknown_module",
      }),
    ]);
  });

  it("rejects a module placed in two sections", () => {
    const map = sampleMap();
    map.sections[1].moduleIds = ["mod-night", "mod-sky"];

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({
        path: ["sections", 1, "moduleIds", 1],
        code: "duplicate_id",
      }),
    ]);
  });

  it("rejects a module listed twice in the same section", () => {
    const map = sampleMap();
    map.sections[1].moduleIds = ["mod-night", "mod-night"];

    expect(issuesOf(map)).toEqual([
      {
        path: ["sections", 1, "moduleIds", 1],
        code: "duplicate_id",
        message: expect.stringContaining(
          'more than once in section "path-practice"',
        ),
      },
    ]);
  });

  it("rejects a module left out of every section when the map has sections", () => {
    const map = sampleMap();
    map.sections[1].moduleIds = ["mod-sky"];
    map.sections[0].moduleIds = ["mod-tools"];

    expect(issuesOf(map)).toEqual([
      expect.objectContaining({
        path: ["modules", 2],
        code: "module_without_section",
      }),
    ]);
  });

  it.each([
    ["nothing", null],
    ["a list", []],
    ["modules that are not a list", { ...sampleMap(), modules: "many" }],
    ["a module that is not an object", { ...sampleMap(), modules: [null] }],
    [
      "a lesson that is not an object",
      {
        ...sampleMap(),
        modules: [{ sourceId: "m", title: "M", lessons: [7] }],
      },
    ],
    ["a course without a link", { ...sampleMap(), course: { sourceId: "c" } }],
  ])("rejects %s without throwing", (_label, input) => {
    expect(issuesOf(input).length).toBeGreaterThan(0);
  });

  it("reports every problem at once, each with its own path", () => {
    const map = sampleMap();
    map.modules[0].title = "";
    map.modules[2].lessons[1].url = "https://elsewhere.test/quiz";

    expect(issuesOf(map).map((issue) => issue.path)).toEqual([
      ["modules", 0, "title"],
      ["modules", 2, "lessons", 1, "url"],
    ]);
  });
});
