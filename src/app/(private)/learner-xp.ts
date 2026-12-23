import { cache } from "react";

import type { LearnerXp } from "@/server/application/read-xp";
import { requireSignedIn } from "@/server/auth/session";

/**
 * The signed-in Learner's Total XP and XP Balance, read once per request so
 * the app shell and the page show the same numbers.
 */
export const readLearnerXp = cache(async (): Promise<LearnerXp> => {
  const { learner, application } = await requireSignedIn();
  return application.readXp(learner, new Date());
});
