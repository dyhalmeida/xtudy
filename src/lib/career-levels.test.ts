import { describe, expect, it } from "vitest";

import {
  CAREER_LEVELS,
  careerLevelAt,
  careerLevelReached,
} from "./career-levels";

describe("careerLevelAt", () => {
  const last = CAREER_LEVELS[CAREER_LEVELS.length - 1];

  it.each([
    [0, "Estagiário"],
    [1199, "Estagiário"],
    [1200, "Júnior I"],
    [1201, "Júnior I"],
    [10799, "Pleno I"],
    [10800, "Pleno II"],
    [10801, "Pleno II"],
    [27599, "Staff"],
    [27600, "Principal"],
    [27601, "Principal"],
    [1_000_000, "Principal"],
  ])("puts %i XP at %s", (xp, name) => {
    expect(careerLevelAt(xp).name).toBe(name);
  });

  it("ends at Principal", () => {
    expect(last.name).toBe("Principal");
  });
});

describe("careerLevelReached", () => {
  it("names the level a gain reaches exactly at its threshold", () => {
    expect(careerLevelReached(1190, 1200)?.name).toBe("Júnior I");
  });

  it("says nothing when the gain stops just below the threshold", () => {
    expect(careerLevelReached(1190, 1199)).toBeNull();
  });

  it("says nothing when the Learner was already past the threshold", () => {
    expect(careerLevelReached(1200, 1210)).toBeNull();
  });

  it("names the highest level when a gain crosses several", () => {
    expect(careerLevelReached(1100, 2800)?.name).toBe("Júnior II");
  });

  it("says nothing at the last level", () => {
    expect(careerLevelReached(27600, 30000)).toBeNull();
  });
});
