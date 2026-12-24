/**
 * Whether the Learner collapsed the sidebar, kept in this browser only.
 *
 * Plain TypeScript with no React, so the root layout can import the inline
 * script while the navigation imports the rest. See ADR 0008.
 */

/** The localStorage key that holds the choice. */
export const SIDEBAR_STORAGE_KEY = "xtudy:sidebar";

/**
 * Set to `collapsed` on `<html>` while the sidebar is collapsed. The
 * `sidebar-collapsed:` variant in `globals.css` reads it, so the width is
 * right from the first paint, before React hydrates.
 */
export const SIDEBAR_ATTRIBUTE = "data-sidebar";

const COLLAPSED = "collapsed";

/**
 * Applies the remembered choice to `<html>`. It runs as the inline script
 * below, so it must stay self-contained: no imports, no outer variables.
 */
export function applyStoredSidebar(
  key: string,
  attribute: string,
  collapsed: string,
): void {
  try {
    if (localStorage.getItem(key) === collapsed) {
      document.documentElement.setAttribute(attribute, collapsed);
    }
  } catch {
    // localStorage can be unavailable; the sidebar then starts expanded.
  }
}

/**
 * Runs in `<head>` while the browser parses the HTML, before the first paint.
 * Built from `applyStoredSidebar` so the tests cover the code that runs.
 */
export const sidebarScript = `(${applyStoredSidebar.toString()})(${[
  SIDEBAR_STORAGE_KEY,
  SIDEBAR_ATTRIBUTE,
  COLLAPSED,
]
  .map((value) => JSON.stringify(value))
  .join(",")})`;

/** Used only when localStorage is unavailable, so the toggle still works. */
let collapsedInMemory = false;

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === COLLAPSED;
  } catch {
    return collapsedInMemory;
  }
}

/** Mirrors the choice on `<html>`, where the CSS reads it. */
export function applySidebarCollapsed(collapsed: boolean): void {
  if (collapsed) {
    document.documentElement.setAttribute(SIDEBAR_ATTRIBUTE, COLLAPSED);
  } else {
    document.documentElement.removeAttribute(SIDEBAR_ATTRIBUTE);
  }
}

/** Remembers the choice and applies it to the page. */
export function saveSidebarCollapsed(collapsed: boolean): void {
  collapsedInMemory = collapsed;
  try {
    if (collapsed) {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, COLLAPSED);
    } else {
      localStorage.removeItem(SIDEBAR_STORAGE_KEY);
    }
  } catch {
    // Private mode or storage disabled: the choice lasts until the reload.
  }
  applySidebarCollapsed(collapsed);
}
