import type { Database } from "@/server/db/client";
import { insertJourney } from "./journey-edit";
import { normalizeTitle } from "./journey-title";
import type { Learner } from "./learner";

export type CreateJourneyResult =
  | {
      status: "created";
      journeyId: string;
      /** Whether it became the Active Journey: only the Learner's first does. */
      active: boolean;
    }
  | { status: "invalid_title" };

/**
 * Creates an empty Journey, to be filled with Phases and Modules. For one
 * built from a Course, see `createDefaultJourney`.
 */
export async function createJourney(
  db: Database,
  learner: Learner,
  now: Date,
  input: { title: string },
): Promise<CreateJourneyResult> {
  const title = normalizeTitle(input.title);
  if (title === null) return { status: "invalid_title" };

  const created = await db.transaction((tx) =>
    insertJourney(tx, learner, title, now),
  );
  return { status: "created", journeyId: created.id, active: created.active };
}
