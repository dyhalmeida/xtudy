# Xtudy setup, deployment and development guide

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

To migrate production, run `DATABASE_URL=<direct connection string> pnpm db:migrate` before deploying code that needs the change. Use Neon's **direct** connection string, not the pooled one (see [Deploying to Vercel and Neon](#deploying-to-vercel-and-neon)).

How to add an operation, a migration and a test is described in [application-layer.md](application-layer.md).

## Deploying to Vercel and Neon

Production runs on Vercel with PostgreSQL 19 on Neon, both in AWS US East 1 (N. Virginia), so each query stays inside one region. `vercel.json` pins the Vercel Functions to `iad1`, the Vercel region in `us-east-1`, so the region does not depend on a dashboard setting. If you move the Neon project, change `regions` in `vercel.json` to match. The app's calendar does not depend on the region: it counts days in São Paulo time. Follow the steps in order.

1. **Create the Neon project.** In the Neon console, create a project with PostgreSQL 19 and the region **AWS US East 1 (N. Virginia)**. Open **Connect** and copy two connection strings for the same database and role:
   - the **direct** one, with a host like `ep-xxxx.us-east-1.aws.neon.tech`;
   - the **pooled** one, with `-pooler` in the host, like `ep-xxxx-pooler.us-east-1.aws.neon.tech`.

   Keep the `sslmode=require` Neon puts in both.

2. **Create the production GitHub OAuth app.** Follow [Creating the GitHub OAuth app](#creating-the-github-oauth-app) with the production domain Vercel will serve. If you do not have a custom domain yet, use the `*.vercel.app` production address of the project.

3. **Run the first migration with the direct connection string.**

   ```sh
   DATABASE_URL='<direct connection string>' pnpm db:migrate
   ```

   Migrations use the direct URL because Neon's pooler is PgBouncer in transaction mode, which does not keep session state between transactions. Schema changes, `pg_dump` and `pg_restore` are meant for direct connections. The app uses the pooled URL because each Vercel Function instance opens its own connections (up to 5 each, see `src/server/db/client.ts`), and the pooler accepts many more clients than a Neon compute accepts direct connections. The app works through the pooler without extra options: Neon's PgBouncer supports protocol-level prepared statements, which is what postgres.js uses.

4. **Import the repository in Vercel.** Create a project from the GitHub repository and keep the detected Next.js settings. Before the first deploy, add the six variables from the [environment table](#environment-variables) to the **Production** environment only, so preview deployments keep running without a database or sign-in:
   - `DATABASE_URL` is the **pooled** connection string;
   - `BETTER_AUTH_URL` is the production address, without a trailing slash, the same as the OAuth app's **Homepage URL**;
   - the other four come from the steps above and from the [allow list](#environment-variables).

   Vercel reads `pnpm-lock.yaml` and installs with pnpm 10. To pin the exact version from `packageManager`, add `ENABLE_EXPERIMENTAL_COREPACK=1` to the project's environment variables.

5. **Deploy and check.**
   - A listed account signs in with GitHub and lands on the home page.
   - An account that is not on `ALLOWED_GITHUB_IDS` sees the restricted-access notice and gets no session.
   - A preview deployment (open a pull request) renders `/entrar` with the "sign-in unavailable" message, and private pages send you there.

6. **Optional: copy the local data to Neon.** The local database runs in the `xtudy-database` compose container, with the user and database from `.env.development`. Restore into a Neon database that is **empty**, and skip step 3 for it: the dump carries the tables and Drizzle's own `drizzle.__drizzle_migrations` table, so Drizzle sees the schema as already migrated. If you ran step 3 first, drop and recreate the Neon database, or add `--clean --if-exists` to `pg_restore`. Both commands use the direct connection string for Neon, and a PostgreSQL 19 client so it is not older than the dump:

   ```sh
   podman exec xtudy-database sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-privileges' > xtudy.dump

   podman run --rm -i docker.io/library/postgres:19.0 \
     pg_restore --no-owner --no-privileges --dbname='<direct connection string>' < xtudy.dump
   ```

   Delete `xtudy.dump` afterwards: it holds your study data and session rows. Then run the step 3 command once. It applies nothing when the dump was current, and applies what is missing when it was not.

7. **Future migrations.** After `pnpm db:generate` and a merged change, run the command from step 3 with the direct URL **before** deploying the code that needs the change.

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
