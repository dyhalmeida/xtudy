import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppNav } from "./app-nav";

const pathname = vi.hoisted(() => ({ current: "/prototype/store" }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathname.current,
}));

describe("AppNav", () => {
  beforeEach(() => {
    pathname.current = "/prototype/store";
  });

  it("links the three areas and marks the one on screen", () => {
    render(
      <AppNav
        xpBalance="760 XP"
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

  it("marks an area current on its nested pages only when asked", () => {
    pathname.current = "/catalogo/cursos/c1";

    render(
      <AppNav
        xpBalance="0 XP"
        items={[
          { href: "/", label: "Jornada", icon: "journey" },
          {
            href: "/catalogo",
            label: "Catálogo",
            icon: "catalog",
            matchNested: true,
          },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "Catálogo" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Jornada" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("marks Journeys current on the editor of a Journey, and not Journey", () => {
    pathname.current = "/jornadas/j1/fases/p1/adicionar";

    render(
      <AppNav
        xpBalance="0 XP"
        items={[
          { href: "/", label: "Jornada", icon: "journey" },
          {
            href: "/jornadas",
            label: "Jornadas",
            icon: "journeys",
            matchNested: true,
          },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "Jornadas" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Jornada" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
