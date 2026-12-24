import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LevelReachedBanner } from "./level-reached";

describe("LevelReachedBanner", () => {
  it("names the level reached", () => {
    render(<LevelReachedBanner param="1" totalXp={1200} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Novo nível alcançado: Júnior I",
    );
  });

  it.each([
    ["a level above the Total XP", "2", 1200],
    ["the first level", "0", 5000],
    ["a position that does not exist", "99", 30000],
    ["text", "abc", 30000],
    [undefined, undefined, 30000],
  ])("says nothing for %s", (_label, param, totalXp) => {
    render(<LevelReachedBanner param={param} totalXp={totalXp as number} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
