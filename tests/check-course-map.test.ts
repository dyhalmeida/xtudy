import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const sample = path.resolve(
  "tests/fixtures/course-maps/fictional.course-map.json",
);
const workDir = mkdtempSync(path.join(tmpdir(), "course-map-check-"));

// Runs the command the way a Learner or the mapping skill does.
function check(...args: string[]) {
  const result = spawnSync("pnpm", ["--silent", "course-map:check", ...args], {
    encoding: "utf8",
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

function writeMap(name: string, content: string): string {
  const file = path.join(workDir, name);
  writeFileSync(file, content);
  return file;
}

describe("course-map:check command", () => {
  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  it("prints the totals of a valid map", () => {
    const { status, stdout, stderr } = check(sample);

    expect(status).toBe(0);
    expect(stderr).toBe("");
    expect(stdout).toContain("Course Map is valid");
    expect(stdout).toContain("Curso Fictício de Astronomia de Bolso");
    expect(stdout).toContain("Completeness: complete");
    expect(stdout).toContain("Sections: 2");
    expect(stdout).toContain("Modules: 3");
    expect(stdout).toContain("Lessons: 7 (4 video, 1 text, 1 link, 1 quiz)");
    expect(stdout).toContain("Video duration: 35m 45s");
  });

  it("flags videos without a duration", () => {
    const { status, stdout } = check(sample);

    expect(status).toBe(0);
    expect(stdout).toContain("1 video without a duration");
    expect(stdout).toContain(
      'modules[1].lessons[0] "Binóculos ou telescópio?" (les-binoculars)',
    );
  });

  it("lists every error with the path of the offending item", () => {
    const map = JSON.parse(readFileSync(sample, "utf8"));
    map.modules[1].lessons[0].url = "https://player.video.test/embed/1";
    map.modules[2].lessons[1].sourceId = "les-welcome";
    const file = writeMap("broken.course-map.json", JSON.stringify(map));

    const { status, stderr } = check(file);

    expect(status).toBe(1);
    expect(stderr).toContain("Course Map is invalid (2 errors)");
    expect(stderr).toMatch(
      /modules\[1\]\.lessons\[0\]\.url: .*original platform/,
    );
    expect(stderr).toMatch(
      /modules\[2\]\.lessons\[1\]\.sourceId: .*les-welcome/,
    );
  });

  it("prints every error of a map with many errors", () => {
    const map = JSON.parse(readFileSync(sample, "utf8"));
    const lesson = map.modules[0].lessons[2];
    map.modules[0].lessons = Array.from({ length: 2000 }, (_, index) => ({
      ...lesson,
      sourceId: `les-${index}`,
      url: `https://cdn.video.test/stream/${index}`,
    }));
    const file = writeMap("huge.course-map.json", JSON.stringify(map));

    const { status, stderr } = check(file);

    expect(status).toBe(1);
    expect(stderr).toContain("Course Map is invalid (2000 errors)");
    expect(stderr).toContain("modules[0].lessons[1999].url");
  });

  it("rejects a file that is not JSON", () => {
    const file = writeMap("not-json.course-map.json", "{ modules: ");

    const { status, stderr } = check(file);

    expect(status).toBe(1);
    expect(stderr).toContain("not valid JSON");
  });

  it("rejects a file that does not exist", () => {
    const { status, stderr } = check(path.join(workDir, "missing.json"));

    expect(status).toBe(1);
    expect(stderr).toContain("Cannot read");
  });

  it("explains its usage when no file is given", () => {
    const { status, stderr } = check();

    expect(status).toBe(1);
    expect(stderr).toContain("Usage: pnpm course-map:check <file>");
  });
});
