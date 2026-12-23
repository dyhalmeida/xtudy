# Map courses through the learner's browser

Course platforms sit behind a login and rarely offer a public API. An agent skill therefore reads the structure from inside the learner's own logged-in browser and writes a course map file, which the learner uploads. The app never holds third-party credentials and never contacts those platforms, at the cost of a manual step for each import or update.

The skill is platform-agnostic: every platform produces the same course map format, and what is specific to one platform stays in the skill, never in the app.

## Considered Options

- **Server-side scraping**: would automate updates, but requires storing the learner's credentials for each platform.

## Consequences

Platform responses can carry session tokens, personal data and playback links. The skill keeps only an allowlist of structural fields, and session tokens must not leave the page.
