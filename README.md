<p align="center"><img src="public/brand/xtudy-icon.svg" alt="" width="96"></p>

<h1 align="center">Xtudy</h1>

Xtudy is a gamified study platform. A Learner follows courses hosted on other platforms, earns XP for each Lesson they complete, and spends that XP on real-life Rewards they define for themselves. Xtudy stores only the structure of a Course and links to it, never the course material.

## Features

- Sign in with GitHub. Only the accounts on an allow list get a session.
- Import a Course Map into a private Catalog. A re-import keeps completed Lessons that no longer exist as Archived Lessons.
- Archive, restore or delete Courses in the Catalog.
- Build Journeys from the Modules of one or more Courses, and organize them in Phases. One Journey at a time is the Active Journey.
- Complete a Lesson to earn XP. XP builds Total XP and moves the Learner up the Career Levels.
- Track Study Days, Streak and Study Time in the Consistency Panel.
- Create Rewards with a price in XP and optional Reward Locks (minimum Study Time today, allowed weekdays).
- Spend XP Balance in the Store on Rewards and Rest Days. A Rest Day keeps the Streak. A Purchase can be cancelled from the history.
- Collapse the sidebar. The browser remembers the choice.

## Run it locally

Requirements: Node.js 22, pnpm 10, and Podman (or Docker) with Compose.

1. Install the dependencies:

   ```sh
   pnpm install
   ```

2. Start the local PostgreSQL 19 database and wait until it is healthy:

   ```sh
   podman compose up -d --wait
   ```

   It listens on port 5432 with the credentials in `.env.development`.

3. Apply the migrations:

   ```sh
   pnpm db:migrate
   ```

4. Create the GitHub OAuth app (see [Creating the GitHub OAuth app](#creating-the-github-oauth-app)). You need its Client ID and secret for the next step.

5. Copy `.env.example` to `.env.local` and fill in the variables (see [Environment variables](#environment-variables)):

   ```sh
   cp .env.example .env.local
   ```

6. Start the development server:

   ```sh
   pnpm dev
   ```

7. Open <http://localhost:3000> and sign in with GitHub.

## Environment variables

Set these in `.env.local`. `DATABASE_URL` already comes from `.env.development` for local development, so you only fill in the other five.

| Variable               | Description                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `DATABASE_URL`         | PostgreSQL connection string. Local development sets it in `.env.development`.       |
| `BETTER_AUTH_SECRET`   | At least 32 random characters, used to sign sessions.                                |
| `BETTER_AUTH_URL`      | Where the app is served from, without a trailing slash: `http://localhost:3000`.     |
| `GITHUB_CLIENT_ID`     | Client ID of the GitHub OAuth app.                                                   |
| `GITHUB_CLIENT_SECRET` | Client secret of the GitHub OAuth app.                                               |
| `ALLOWED_GITHUB_IDS`   | Numeric IDs of the GitHub accounts allowed to sign in, separated by commas.          |

Generate the secret with:

```sh
openssl rand -base64 32
```

Find your numeric GitHub user ID with the GitHub CLI, or open `https://api.github.com/users/<login>` and read the `id` field:

```sh
gh api users/<login> --jq .id
```

Sign-in needs all six variables. If one is missing or invalid, the app still renders, but the sign-in page says that sign-in is unavailable.

## Creating the GitHub OAuth app

A GitHub OAuth app accepts one callback URL. For local development, create a separate app for it.

1. On GitHub, open **Settings**, then **Developer settings**, then **OAuth Apps**, and click **New OAuth App**.
2. Fill in the form:
   - **Application name**: `Xtudy (local)`
   - **Homepage URL**: `http://localhost:3000`
   - **Authorization callback URL**: `http://localhost:3000/api/auth/callback/github`
   - Leave **Enable Device Flow** unchecked.
3. Click **Register application**.
4. Copy the **Client ID** into `GITHUB_CLIENT_ID` in `.env.local`.
5. Click **Generate a new client secret** and copy it into `GITHUB_CLIENT_SECRET`. GitHub shows it only once.

Keep `BETTER_AUTH_URL` equal to the Homepage URL. If you run the dev server on another port, change the port in all three places.

## More

Deploying to Vercel and Neon, database migrations, scripts, tests and Course Maps are covered in [docs/setup-and-deployment.md](docs/setup-and-deployment.md).
