import { describe, expect, it } from "vitest";
import { formatCount } from "./format-count";

describe("formatCount", () => {
  it("picks the singular for one and the plural otherwise, with pt-BR digits", () => {
    expect(formatCount(1, "aula", "aulas")).toBe("1 aula");
    expect(formatCount(0, "aula", "aulas")).toBe("0 aulas");
    expect(formatCount(1440, "aula", "aulas")).toBe("1.440 aulas");
  });
});
