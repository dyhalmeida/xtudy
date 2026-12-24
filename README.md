# xtudy

Xtudy now and up your XP

## Requirements

Node.js 22, pnpm 10 and Podman (or Docker) with Compose.

## Getting started

1. Install the dependencies:

   ```sh
   pnpm install
   ```

2. Start the local PostgreSQL 19 database and wait until it is healthy:

   ```sh
   podman compose up -d --wait
   ```

   It listens on port 5432 with the credentials in `.env.development`.

3. Apply the migrations to the local database:

   ```sh
   pnpm db:migrate
   ```

4. Copy `.env.example` to `.env.local` and fill in the sign-in variables (see below).

5. Start the development server:

   ```sh
   pnpm dev
   ```

## Environment variables

| Variable               | Description                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`         | PostgreSQL connection string. Set for local development in `.env.development`.                     |
| `BETTER_AUTH_SECRET`   | At least 32 random characters, used to sign sessions. Generate one with `openssl rand -base64 32`. |
| `BETTER_AUTH_URL`      | The address the app is served from, without a trailing slash, such as `http://localhost:3000`.     |
| `GITHUB_CLIENT_ID`     | Client ID of the GitHub OAuth app.                                                                 |
| `GITHUB_CLIENT_SECRET` | Client secret of the GitHub OAuth app.                                                             |
| `ALLOWED_GITHUB_IDS`   | Numeric user IDs of the GitHub accounts allowed to sign in, separated by commas. See below.        |

Sign-in needs all of them. If any is missing or invalid, the app still builds and renders, the sign-in page says that sign-in is unavailable, and every private page sends visitors to it. Preview deployments run this way on purpose, with none of these variables set. In production, a missing variable therefore closes the app instead of opening it, and the server logs which variable is wrong.

An account that signs in with GitHub but is not on `ALLOWED_GITHUB_IDS` sees a restricted-access notice and gets no session. Removing an ID from the list also deletes that Learner's sessions on their next request.

The list holds numeric user IDs rather than logins because GitHub frees a login when its owner renames the account, and anyone can then claim it. To find an account's ID, run `gh api users/<login> --jq .id` or open `https://api.github.com/users/<login>` and read the `id` field.

## Creating the GitHub OAuth app

GitHub OAuth apps accept a single callback URL, so create one app for production and, if you want to sign in locally, a second one for development.

1. On GitHub, open **Settings** → **Developer settings** → **OAuth Apps** and click **New OAuth App**.
2. Fill in the form:
   - **Application name**: `Xtudy` (or `Xtudy (local)` for the development app)
   - **Homepage URL**: the production address, such as `https://xtudy.example.com`, or `http://localhost:3000`
   - **Authorization callback URL**: the same address followed by `/api/auth/callback/github`:
     - production: `https://<production domain>/api/auth/callback/github`
     - local development: `http://localhost:3000/api/auth/callback/github`
   - Leave **Enable Device Flow** unchecked.
3. Click **Register application**.
4. Copy the **Client ID** into `GITHUB_CLIENT_ID`.
5. Click **Generate a new client secret** and copy it into `GITHUB_CLIENT_SECRET`. GitHub shows it only once.
6. Set `BETTER_AUTH_URL` to the same address as the **Homepage URL**.

Locally, these values go in `.env.local`. On Vercel, add every variable from the table to the **Production** environment only, so preview deployments keep running without a database or sign-in.

The app asks GitHub for the `read:user` and `user:email` scopes, only to read the name, avatar, login and primary email. It does not store GitHub tokens.

## Database and migrations

The schema lives in `src/server/db/schema.ts` and the SQL migrations in `drizzle/`.

| Command            | Description                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| `pnpm db:generate` | Write a new migration from the changes in the schema                                              |
| `pnpm db:migrate`  | Apply pending migrations to `DATABASE_URL` (from `.env.local` or `.env.development` when not set) |

To migrate production, run `DATABASE_URL=<production connection string> pnpm db:migrate` before deploying code that needs the change.

How to add an operation, a migration and a test is described in [docs/application-layer.md](docs/application-layer.md).

## Scripts

| Command                        | Description                                                        |
| ------------------------------ | ------------------------------------------------------------------ |
| `pnpm dev`                     | Start the development server                                       |
| `pnpm build`                   | Create the production build                                        |
| `pnpm lint`                    | Run Biome, then ESLint (Vitest rules only)                         |
| `pnpm format`                  | Apply Biome formatting and safe fixes                              |
| `pnpm typecheck`               | Generate route types and run `tsc`                                 |
| `pnpm test`                    | Build the app, then run all tests once                             |
| `pnpm test:unit`               | Run only the component tests (`src/`)                              |
| `pnpm test:application`        | Run the application-layer tests against PostgreSQL (`src/server/`) |
| `pnpm test:server`             | Build the app, then test it on a real server (`tests/`)            |
| `pnpm db:generate`             | Write a migration from schema changes                              |
| `pnpm db:migrate`              | Apply pending migrations                                           |
| `pnpm course-map:check <file>` | Validate a Course Map and print its totals                         |

Add UI components with `pnpm exec shadcn add <component>`.

The application and server tests need the PostgreSQL server from `podman compose up -d --wait`. Each run creates its own database named `xtudy_test_<unique suffix>`, migrates it from scratch and drops it at the end, so several checkouts can run tests against the same server at once. To use another server, set `TEST_DATABASE_SERVER_URL` to a connection string for one of its databases, such as `postgres://user:password@host:5432/postgres`. The user needs permission to create databases.

The server tests never contact GitHub. They sign in through a local stand-in for GitHub's OAuth endpoints that exists only in `tests/helpers/`.

Lefthook checks staged files on pre-commit. On pre-push it runs Biome, ESLint, the type check, the build and the tests.

## Course Maps

The Course Map format is defined in `src/lib/course-map/schema.ts` (version 1). Name generated maps `*.course-map.json` or keep them in a `course-maps/` folder: Git ignores both, because maps describe third-party courses. The only tracked map is the fictional sample in `tests/fixtures/course-maps/`.

To create a map, ask an agent to run the `map-course` skill (`.claude/skills/map-course/`) with the course URL. It reads the structure from your own signed-in Chrome, through the `chrome-devtools-autoconnect` MCP, and writes the map to `course-maps/`. Its notes per platform live in `.claude/skills/map-course/platforms/`.
