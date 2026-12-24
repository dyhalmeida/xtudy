# Application layer

Every system operation, such as importing a Course Map, completing a Lesson or buying a Reward, lives in the application layer under `src/server/application/`. Pages and server actions call it and never touch the database directly.

## Rules

- An operation receives the **Learner** it runs for and the current time (`now: Date`) as explicit arguments, followed by its own input. It never reads the session, cookies or the clock itself.
- An operation reads and changes only that Learner's data. Every query filters by `learner.id`.
- Days are calendar days in `America/Sao_Paulo`. Use `studyDayOf(now)` from `study-day.ts` rather than `Date` methods.
- The layer is plain TypeScript with no Next.js imports, so tests call it directly.

## Calling it from a page or a server action

`requireSignedIn()` from `src/server/auth/session.ts` returns the signed-in Learner and the application, and redirects visitors to the sign-in page. Call it first in every private page and every server action, even when the proxy already checked for a session cookie: the proxy only checks that a cookie exists.

```tsx
async function LearnerHome() {
  const { learner, application } = await requireSignedIn();
  const profile = await application.readProfile(learner, new Date());
  // ...
}
```

```ts
"use server";

export async function completeLesson(formData: FormData): Promise<void> {
  const { learner, application } = await requireSignedIn();
  await application.completeLesson(learner, new Date(), {
    lessonId: String(formData.get("lessonId")),
  });
}
```

A Route Handler that the browser fetches, such as `src/app/api/jornada-ativa/fases/[phaseId]/aulas/route.ts`, calls `getSignedIn()` instead and answers 401 for a visitor, since a redirect to the sign-in page means nothing to `fetch`.

Session reads happen at request time, so with Cache Components the component that calls `requireSignedIn()` sits behind a `<Suspense>` boundary (see `src/app/(private)/page.tsx`).

## Adding an operation

1. Write a failing test in `src/server/application/<operation>.test.ts` (see below).
2. Implement the operation in `src/server/application/<operation>.ts` as a function taking `(db, learner, now, input)`.
3. Expose it in `createApplication` in `src/server/application/application.ts` as `(learner, now, input) => operation(db, learner, now, input)` and add it to the `Application` type.

## Adding a migration

1. Change the tables in `src/server/db/schema.ts`. Property names are camelCase; columns become snake_case.
2. Run `pnpm db:generate` and commit the new files in `drizzle/`, including `drizzle/meta/`.
3. Run `pnpm db:migrate` to apply it to the local database.

Never edit a migration that has been merged. If another branch merged a migration first, delete your unmerged migration files and run `pnpm db:generate` again. CI fails when the migrations do not match the schema.

## Adding a test

Application tests run in the `application` Vitest project (`pnpm test:application`) against a real PostgreSQL database. The global setup in `tests/setup/database.ts` creates one database per run, migrates it from scratch and drops it at the end. Tests share that database, so each test registers its own Learners and never depends on rows created by another test.

```ts
import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { registerLearner } from "../../../tests/helpers/learners";
import { createApplication } from "./application";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);

afterAll(() => connection.close());

describe("completeLesson", () => {
  it("awards the Lesson's XP to the Learner who completed it", async () => {
    const learner = await registerLearner(connection.db);
    const now = new Date("2026-12-23T15:00:00Z");

    // Arrange through other operations, act, then assert on what the
    // Learner would notice: XP, Streak, Catalog or a refusal.
  });
});
```

Pass a fixed `now` so results do not depend on when the test runs. Assert through operations, not by querying tables.
