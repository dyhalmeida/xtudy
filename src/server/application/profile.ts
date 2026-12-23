import { eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { learner as learnerTable } from "@/server/db/schema";
import { type Learner, LearnerNotFoundError } from "./learner";
import { studyDayOf } from "./study-day";

export type Profile = {
  name: string;
  githubLogin: string;
  image: string | null;
  /** Today in São Paulo, as `YYYY-MM-DD`. */
  today: string;
};

export async function readProfile(
  db: Database,
  learner: Learner,
  now: Date,
): Promise<Profile> {
  const [row] = await db
    .select({
      name: learnerTable.name,
      githubLogin: learnerTable.githubLogin,
      image: learnerTable.image,
    })
    .from(learnerTable)
    .where(eq(learnerTable.id, learner.id));

  if (!row) throw new LearnerNotFoundError(learner);

  return { ...row, today: studyDayOf(now) };
}
