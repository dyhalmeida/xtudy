# xtudy

Xtudy now and up your XP

## Requirements

Node.js 22 and pnpm 10.

## Scripts

| Command                        | Description                                             |
| ------------------------------ | ------------------------------------------------------- |
| `pnpm dev`                     | Start the development server                            |
| `pnpm build`                   | Create the production build                             |
| `pnpm lint`                    | Run Biome, then ESLint (Vitest rules only)              |
| `pnpm format`                  | Apply Biome formatting and safe fixes                   |
| `pnpm typecheck`               | Generate route types and run `tsc`                      |
| `pnpm test`                    | Build the app, then run all tests once                  |
| `pnpm test:unit`               | Run only the component tests (`src/`)                   |
| `pnpm test:server`             | Build the app, then test it on a real server (`tests/`) |
| `pnpm course-map:check <file>` | Validate a Course Map and print its totals              |

## Course Maps

The Course Map format is defined in `src/lib/course-map/schema.ts` (version 1). Name generated maps `*.course-map.json` or keep them in a `course-maps/` folder: Git ignores both, because maps describe third-party courses. The only tracked map is the fictional sample in `tests/fixtures/course-maps/`.

Add UI components with `pnpm exec shadcn add <component>`.

Lefthook checks staged files on pre-commit. On pre-push it runs Biome, ESLint, the type check, the build and the tests.
