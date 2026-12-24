import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { phase } from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import {
  lockJourney,
  reordered,
  type Transaction,
  touchJourney,
  writePositions,
} from "./journey-edit";
import { normalizeTitle } from "./journey-title";
import type { Learner } from "./learner";

function phasesOf(tx: Transaction, journeyId: string) {
  return tx
    .select({ id: phase.id, position: phase.position })
    .from(phase)
    .where(eq(phase.journeyId, journeyId))
    .orderBy(asc(phase.position), asc(phase.id));
}

export type CreatePhaseResult =
  | { status: "created"; phaseId: string }
  | { status: "invalid_title" }
  | { status: "not_found" };

/** Adds an empty Phase at the end of one of the Learner's Journeys. */
export async function createPhase(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string; title: string },
): Promise<CreatePhaseResult> {
  const title = normalizeTitle(input.title);
  if (title === null) return { status: "invalid_title" };
  if (!isCatalogId(input.journeyId)) return { status: "not_found" };

  return db.transaction(async (tx) => {
    if (!(await lockJourney(tx, learner, input.journeyId))) {
      return { status: "not_found" } as const;
    }
    const existing = await phasesOf(tx, input.journeyId);
    const [created] = await tx
      .insert(phase)
      .values({
        journeyId: input.journeyId,
        title,
        position: existing.length,
      })
      .returning({ id: phase.id });
    if (!created) throw new Error("The Phase was not saved");

    await touchJourney(tx, input.journeyId, now);
    return { status: "created", phaseId: created.id } as const;
  });
}

export type RenamePhaseResult =
  { status: "renamed" } | { status: "invalid_title" } | { status: "not_found" };

/** Renames a Phase of one of the Learner's Journeys. */
export async function renamePhase(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string; phaseId: string; title: string },
): Promise<RenamePhaseResult> {
  const title = normalizeTitle(input.title);
  if (title === null) return { status: "invalid_title" };
  if (!isCatalogId(input.journeyId) || !isCatalogId(input.phaseId)) {
    return { status: "not_found" };
  }

  return db.transaction(async (tx) => {
    if (!(await lockJourney(tx, learner, input.journeyId))) {
      return { status: "not_found" } as const;
    }
    const renamed = await tx
      .update(phase)
      .set({ title })
      .where(
        and(eq(phase.id, input.phaseId), eq(phase.journeyId, input.journeyId)),
      )
      .returning({ id: phase.id });
    if (renamed.length === 0) return { status: "not_found" } as const;

    await touchJourney(tx, input.journeyId, now);
    return { status: "renamed" } as const;
  });
}

export type MovePhaseResult =
  | { status: "moved" }
  | { status: "invalid_position" }
  | { status: "not_found" };

/**
 * Moves a Phase, with its Modules, to `toIndex` (from 0) among the Phases of
 * its Journey. An index past either end puts it at that end. An index that is
 * not a whole number (NaN, a fraction, infinity) is refused.
 */
export async function movePhase(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string; phaseId: string; toIndex: number },
): Promise<MovePhaseResult> {
  if (!isCatalogId(input.journeyId) || !isCatalogId(input.phaseId)) {
    return { status: "not_found" };
  }
  if (!Number.isInteger(input.toIndex)) return { status: "invalid_position" };

  return db.transaction(async (tx) => {
    if (!(await lockJourney(tx, learner, input.journeyId))) {
      return { status: "not_found" } as const;
    }
    const phases = await phasesOf(tx, input.journeyId);
    const from = phases.findIndex((item) => item.id === input.phaseId);
    if (from === -1) return { status: "not_found" } as const;

    await writePositions(tx, phase, reordered(phases, from, input.toIndex));
    await touchJourney(tx, input.journeyId, now);
    return { status: "moved" } as const;
  });
}

export type DeletePhaseResult = { status: "deleted" } | { status: "not_found" };

/**
 * Deletes a Phase and takes its Modules out of that Journey. The Modules stay
 * in the Catalog and in the Learner's other Journeys.
 */
export async function deletePhase(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string; phaseId: string },
): Promise<DeletePhaseResult> {
  if (!isCatalogId(input.journeyId) || !isCatalogId(input.phaseId)) {
    return { status: "not_found" };
  }

  return db.transaction(async (tx) => {
    if (!(await lockJourney(tx, learner, input.journeyId))) {
      return { status: "not_found" } as const;
    }
    // The Phase Modules go with it: their key to the Phase cascades.
    const deleted = await tx
      .delete(phase)
      .where(
        and(eq(phase.id, input.phaseId), eq(phase.journeyId, input.journeyId)),
      )
      .returning({ id: phase.id });
    if (deleted.length === 0) return { status: "not_found" } as const;

    await writePositions(tx, phase, await phasesOf(tx, input.journeyId));
    await touchJourney(tx, input.journeyId, now);
    return { status: "deleted" } as const;
  });
}
