import type { Database } from "@/server/db/client";
import type { Learner } from "./learner";
import { readProfile } from "./profile";

export type { Learner } from "./learner";
export { LearnerNotFoundError } from "./learner";
export type { Profile } from "./profile";

/**
 * The application layer: every system operation the app offers. Each one
 * receives the Learner it runs for and the current time, and touches only that
 * Learner's data. Pages and server actions call these, never the database.
 */
export function createApplication(db: Database) {
  return {
    readProfile: (learner: Learner, now: Date) => readProfile(db, learner, now),
  };
}

export type Application = ReturnType<typeof createApplication>;
