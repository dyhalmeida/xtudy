import { and, asc, desc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { journey } from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import { lockLearner } from "./journey-edit";
import { normalizeTitle } from "./journey-title";
import type { Learner } from "./learner";

export type RenameJourneyResult =
  { status: "renamed" } | { status: "invalid_title" } | { status: "not_found" };

/** Renames one of the Learner's Journeys. */
export async function renameJourney(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string; title: string },
): Promise<RenameJourneyResult> {
  const title = normalizeTitle(input.title);
  if (title === null) return { status: "invalid_title" };
  if (!isCatalogId(input.journeyId)) return { status: "not_found" };

  const renamed = await db
    .update(journey)
    .set({ title, updatedAt: now })
    .where(
      and(eq(journey.id, input.journeyId), eq(journey.learnerId, learner.id)),
    )
    .returning({ id: journey.id });
  return renamed.length > 0 ? { status: "renamed" } : { status: "not_found" };
}

export type ActivateJourneyResult =
  | { status: "activated" }
  | { status: "already_active" }
  | { status: "not_found" };

/** Makes one of the Learner's Journeys the Active Journey. */
export async function activateJourney(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string },
): Promise<ActivateJourneyResult> {
  if (!isCatalogId(input.journeyId)) return { status: "not_found" };

  return db.transaction(async (tx) => {
    await lockLearner(tx, learner);
    const [target] = await tx
      .select({ active: journey.active })
      .from(journey)
      .where(
        and(eq(journey.id, input.journeyId), eq(journey.learnerId, learner.id)),
      );
    if (!target) return { status: "not_found" } as const;
    if (target.active) return { status: "already_active" } as const;

    // The index allows one active Journey at a time, so the old one steps down
    // first. The "exactly one" check waits until the transaction commits.
    await tx
      .update(journey)
      .set({ active: false, updatedAt: journey.updatedAt })
      .where(and(eq(journey.learnerId, learner.id), eq(journey.active, true)));
    await tx
      .update(journey)
      .set({ active: true, updatedAt: now })
      .where(eq(journey.id, input.journeyId));
    return { status: "activated" } as const;
  });
}

export type DeleteJourneyResult =
  | {
      status: "deleted";
      /** The Journey that became active because the active one went away. */
      activated: { id: string; title: string } | null;
    }
  | { status: "not_found" };

/**
 * Deletes one of the Learner's Journeys with its Phases. The Catalog is not
 * touched. When the Active Journey goes and others remain, the most recently
 * updated one takes its place in the same transaction.
 */
export async function deleteJourney(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string },
): Promise<DeleteJourneyResult> {
  if (!isCatalogId(input.journeyId)) return { status: "not_found" };

  return db.transaction(async (tx) => {
    await lockLearner(tx, learner);
    const [target] = await tx
      .select({ active: journey.active })
      .from(journey)
      .where(
        and(eq(journey.id, input.journeyId), eq(journey.learnerId, learner.id)),
      );
    if (!target) return { status: "not_found" } as const;

    await tx.delete(journey).where(eq(journey.id, input.journeyId));
    if (!target.active) return { status: "deleted", activated: null } as const;

    const [next] = await tx
      .select({ id: journey.id, title: journey.title })
      .from(journey)
      .where(eq(journey.learnerId, learner.id))
      .orderBy(
        desc(journey.updatedAt),
        desc(journey.createdAt),
        asc(journey.id),
      )
      .limit(1);
    if (!next) return { status: "deleted", activated: null } as const;

    await tx
      .update(journey)
      .set({ active: true, updatedAt: now })
      .where(eq(journey.id, next.id));
    return { status: "deleted", activated: next } as const;
  });
}
