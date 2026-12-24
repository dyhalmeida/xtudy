# Load the other Phases' Lessons through a Route Handler

The home page server-renders the Active Journey with only the current Phase's Lessons, so a Journey of thousands of Lessons stays light. A Learner can still complete a Lesson in any Phase, so every other Phase loads its Lessons the first time the Learner opens it. The browser fetches `GET /api/jornada-ativa/fases/[phaseId]/aulas`, a Route Handler that calls `readPhaseLessons` and answers 404 for any Phase outside the signed-in Learner's Active Journey. The Lessons stay in client state for the rest of the page view, so reopening a Phase fetches nothing.

A completion from a loaded Phase goes through the same Server Action as the current Phase's. The action returns the day the Lesson Completion counts for, so the client marks the Lesson completed at once, and the action's `refresh()` updates XP, Career Level, Streak and progress as usual. When a refresh brings progress for a Phase that its loaded Lessons do not match, for example after the level-up redirect or a completion in another tab, the client loads that Phase again and keeps the old Lessons on screen until the answer comes.

## Considered Options

- **A Server Action called on first open**: no URL to maintain, but Next.js dispatches Server Actions one at a time per client. A Phase opened while a completion is in flight would wait for it, and Next.js recommends Route Handlers for reads that are not mutations.
- **A server-rendered segment keyed by the Phase** (a search param or parallel route): it would keep rendering on the server, but each open would be a navigation that renders the whole page again, only one Phase could be addressed at a time, and opening a disclosure would change the URL.
- **Render every Phase's Lessons up front**: the simplest option, but it brings back the heavy first paint that loading only the current Phase avoids.

## Consequences

The current Phase stays server-rendered on first paint, inside the page's partial prerender. The other Phases' Lessons are rendered on the client from JSON, through the same `ModuleBlock` and `LessonRow` components. The Route Handler checks the session itself with `getSignedIn` and answers 401, because the proxy only checks that a session cookie exists. The Catalog Module page is no longer linked from the Journey: the Phase now shows the same Lessons, and lets the Learner complete them.
