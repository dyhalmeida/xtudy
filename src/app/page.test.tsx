import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home", () => {
  it("renders the under construction heading", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Em construção" }),
    ).toBeInTheDocument();
  });
});
