# Keep the sidebar choice in the browser, applied by an inline script

Whether the Learner collapsed the sidebar lives in `localStorage`, not on the server. A small inline script in the root layout's `<head>` reads it while the HTML is parsed and sets `data-sidebar="collapsed"` on `<html>`. The `sidebar-collapsed:` Tailwind variant reads that attribute, so the first paint already has the right width, before React hydrates. React renders the expanded state on the server and during hydration, then catches up through `useSyncExternalStore`, so it never sees a mismatch. Only the toggle's name and state and the tooltips depend on React state. The width and the toggle icon come from CSS.

The private shell is a static shell under Cache Components, with only the Learner's data streamed in. The choice is a display preference for one browser, and nothing on the server needs it.

## Considered Options

- **Cookie read with `cookies()` in the private layout**: the server would render the right width, but reading a cookie makes that part of the shell dynamic. It would need a Suspense boundary whose fallback has no way to know the width, so the sidebar would flash on every load, or the whole shell would wait for the request.
- **Cookie read by the inline script**: works the same as `localStorage`, but sends a cookie the server never reads with every request.

## Consequences

The choice is per browser, not per Learner: a second device starts expanded. If storage is unavailable, the toggle still works until the next reload. `<html>` carries `suppressHydrationWarning`, since the script may add an attribute before React hydrates. A future preference of the same kind, such as a theme, can follow the same pattern.
