import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppNav } from "./app-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/prototype/store",
}));

describe("AppNav", () => {
  it("links the three areas and marks the one on screen", () => {
    render(
      <AppNav
        xpBalance={760}
        items={[
          { href: "/prototype", label: "Jornada", icon: "journey" },
          { href: "/prototype/store", label: "Loja", icon: "store" },
          { href: "/prototype/catalog", label: "Catálogo", icon: "catalog" },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Áreas" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Loja" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Jornada" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByText("760 XP")).toBeInTheDocument();
  });
});
