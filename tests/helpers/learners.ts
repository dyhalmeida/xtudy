import { randomUUID } from "node:crypto";
import type { Learner } from "@/server/application/learner";
import type { Database } from "@/server/db/client";
import { learner as learnerTable } from "@/server/db/schema";

type LearnerDetails = {
  name?: string;
  githubLogin?: string;
};

let nextGitHubId = 1;

/**
 * Registers a Learner the way a first GitHub sign-in would, so application
 * tests can run operations on their behalf. Every call creates a new Learner,
 * which keeps tests independent inside the shared test database.
 */
export async function registerLearner(
  db: Database,
  details: LearnerDetails = {},
): Promise<Learner> {
  const id = randomUUID();
  const githubLogin = details.githubLogin ?? `learner-${id.slice(0, 8)}`;

  await db.insert(learnerTable).values({
    id,
    name: details.name ?? githubLogin,
    email: `${githubLogin}@users.noreply.github.com`,
    githubId: String(nextGitHubId++),
    githubLogin,
  });

  return { id };
}
