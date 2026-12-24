import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppNav, type IAppNavItem } from "./app-nav";
import {
  applyStoredSidebar,
  SIDEBAR_ATTRIBUTE,
  SIDEBAR_STORAGE_KEY,
  sidebarScript,
} from "./sidebar-preference";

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

describe("AppNav sidebar", () => {
  const items: IAppNavItem[] = [
    { href: "/", label: "Jornada", icon: "journey" },
    { href: "/loja", label: "Loja", icon: "store" },
    { href: "/catalogo", label: "Catálogo", icon: "catalog" },
  ];

  beforeEach(() => {
    pathname.current = "/loja";
    localStorage.clear();
    document.documentElement.removeAttribute(SIDEBAR_ATTRIBUTE);
  });

  it("starts expanded and offers to collapse the sidebar it controls", () => {
    render(<AppNav xpBalance="760 XP" items={items} />);

    const toggle = screen.getByRole("button", { name: "Recolher menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute(
      "aria-controls",
      screen.getByRole("navigation", { name: "Áreas" }).id,
    );
  });

  it("collapses on click, remembers it, and offers to expand", () => {
    render(<AppNav xpBalance="760 XP" items={items} />);

    fireEvent.click(screen.getByRole("button", { name: "Recolher menu" }));

    const toggle = screen.getByRole("button", { name: "Expandir menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("collapsed");
    expect(document.documentElement).toHaveAttribute(
      SIDEBAR_ATTRIBUTE,
      "collapsed",
    );

    fireEvent.click(toggle);

    expect(
      screen.getByRole("button", { name: "Recolher menu" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBeNull();
    expect(document.documentElement).not.toHaveAttribute(SIDEBAR_ATTRIBUTE);
  });

  it("shows the full logo, and swaps it for the symbol alone on the rail", () => {
    render(<AppNav xpBalance="760 XP" items={items} />);

    // Both are named "Xtudy". CSS shows one of them, picked by the same
    // `sidebar-collapsed:` variant as the width, and a hidden one is out of the
    // accessibility tree. jsdom does not load the CSS, so it sees both.
    const [full, symbol] = screen.getAllByRole("img", { name: "Xtudy" });
    expect(full).toHaveAttribute("src", "/brand/xtudy-logo.svg");
    expect(full).toHaveClass("lg:sidebar-collapsed:hidden");
    expect(symbol).toHaveClass("hidden", "lg:sidebar-collapsed:block");
    expect(screen.getAllByRole("img", { name: "Xtudy" })).toHaveLength(2);
  });

  it("keeps each link's name and the current area when collapsed", () => {
    render(<AppNav xpBalance="760 XP" items={items} />);

    fireEvent.click(screen.getByRole("button", { name: "Recolher menu" }));

    expect(screen.getByRole("link", { name: "Loja" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Jornada" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByRole("link", { name: "Catálogo" })).toBeInTheDocument();
    expect(screen.getByText("760 XP")).toBeInTheDocument();
  });

  it("starts collapsed when the Learner collapsed it before", () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, "collapsed");

    render(<AppNav xpBalance="760 XP" items={items} />);

    expect(
      screen.getByRole("button", { name: "Expandir menu" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(document.documentElement).toHaveAttribute(
      SIDEBAR_ATTRIBUTE,
      "collapsed",
    );
  });

  it("applies the remembered choice to the page before React loads", () => {
    const run = () =>
      applyStoredSidebar(SIDEBAR_STORAGE_KEY, SIDEBAR_ATTRIBUTE, "collapsed");

    expect(sidebarScript).toContain(applyStoredSidebar.toString());

    run();
    expect(document.documentElement).not.toHaveAttribute(SIDEBAR_ATTRIBUTE);

    localStorage.setItem(SIDEBAR_STORAGE_KEY, "collapsed");
    run();
    expect(document.documentElement).toHaveAttribute(
      SIDEBAR_ATTRIBUTE,
      "collapsed",
    );
  });
});
