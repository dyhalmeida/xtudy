import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "./logo";

describe("Logo", () => {
  it("is the full logo by default, an image named Xtudy", () => {
    render(<Logo />);

    const logo = screen.getByRole("img", { name: "Xtudy" });
    expect(logo.tagName).toBe("IMG");
    expect(logo).toHaveAttribute("src", "/brand/xtudy-logo.svg");
  });

  it("renders the symbol alone, an image named Xtudy", () => {
    const { container } = render(<Logo variant="symbol" />);

    const logo = screen.getByRole("img", { name: "Xtudy" });
    expect(logo.tagName.toLowerCase()).toBe("svg");
    expect(logo).toHaveAttribute("viewBox", "0 0 28 28");
    expect(container.querySelectorAll("path")).toHaveLength(2);
  });

  it("colors the X with the text color and the arrow with the XP token", () => {
    const { container } = render(<Logo variant="symbol" />);

    const [xPath, arrowPath] = container.querySelectorAll("path");
    expect(xPath).toHaveAttribute("fill", "currentColor");
    expect(arrowPath).toHaveClass("fill-xp");
  });

  it("hides the full logo from assistive technology when decorative", () => {
    // An <img> with an empty alt is presentational.
    render(<Logo decorative />);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByAltText("Xtudy")).not.toBeInTheDocument();
  });

  it("hides the symbol from assistive technology when decorative", () => {
    const { container } = render(<Logo variant="symbol" decorative />);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Xtudy")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("lets the caller size it", () => {
    render(<Logo variant="symbol" className="size-14" />);

    expect(screen.getByRole("img", { name: "Xtudy" })).toHaveClass("size-14");
  });
});
