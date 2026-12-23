import { describe, expect, it } from "vitest";

import { parsePosition } from "./position";

describe("parsePosition", () => {
  it("reads whole numbers and the end", () => {
    expect(parsePosition("0")).toBe(0);
    expect(parsePosition("3")).toBe(3);
    expect(parsePosition("end")).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("refuses an empty, blank or malformed position instead of reading it as 0", () => {
    for (const value of ["", "  ", "1.5", "abc", "1e400"]) {
      expect(parsePosition(value)).toBeNaN();
    }
  });
});
