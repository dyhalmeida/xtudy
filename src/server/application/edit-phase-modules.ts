import { and, asc, eq, isNull } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { course, courseModule, phase, phaseModule } from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import {
  lockJourney,
  reordered,
  type Transaction,
  touchJourney,
  writePositions,
} from "./journey-edit";
import type { Learner } from "./learner";

function modulesOf(tx: Transaction, phaseId: string) {
  return tx
    .select({ id: phaseModule.id, position: phaseModule.position })
    .from(phaseModule)
    .where(eq(phaseModule.phaseId, phaseId))
    .orderBy(asc(phaseModule.position), asc(phaseModule.id));
}

async function phaseBelongsToJourney(
  tx: Transaction,
  journeyId: string,
  phaseId: string,
): Promise<boolean> {
  const [found] = await tx
    .select({ id: phase.id })
    .from(phase)
    .where(and(eq(phase.id, phaseId), eq(phase.journeyId, journeyId)));
  return found !== undefined;
}

export type AddModuleResult =
  | { status: "added" }
  | { status: "already_in_journey" }
  | { status: "module_not_found" }
  | { status: "not_found" };

/**
 * Adds a whole Module to the end of a Phase. It can come from any Course in
 * the Learner's Catalog, and appears at most once in a Journey.
 */
export async function addModule(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string; phaseId: string; moduleId: string },
): Promise<AddModuleResult> {
  if (!isCatalogId(input.journeyId) || !isCatalogId(input.phaseId)) {
    return { status: "not_found" };
  }
  if (!isCatalogId(input.moduleId)) return { status: "module_not_found" };

  return db.transaction(async (tx) => {
    if (
      !(await lockJourney(tx, learner, input.journeyId)) ||
      !(await phaseBelongsToJourney(tx, input.journeyId, input.phaseId))
    ) {
      return { status: "not_found" } as const;
    }

    // The database does not tie a Module to the Learner of the Journey, so
    // this is the check that keeps another Learner's Catalog out of reach.
    const [owned] = await tx
      .select({ id: courseModule.id })
      .from(courseModule)
      .innerJoin(course, eq(course.id, courseModule.courseId))
      .where(
        and(
          eq(courseModule.id, input.moduleId),
          eq(course.learnerId, learner.id),
          // Modules of an archived Course are not offered for new additions.
          isNull(course.archivedAt),
        ),
      );
    if (!owned) return { status: "module_not_found" } as const;

    const [already] = await tx
      .select({ id: phaseModule.id })
      .from(phaseModule)
      .where(
        and(
          eq(phaseModule.journeyId, input.journeyId),
          eq(phaseModule.moduleId, input.moduleId),
        ),
      );
    if (already) return { status: "already_in_journey" } as const;

    const inPhase = await modulesOf(tx, input.phaseId);
    await tx.insert(phaseModule).values({
      phaseId: input.phaseId,
      journeyId: input.journeyId,
      moduleId: input.moduleId,
      position: inPhase.length,
    });
    await touchJourney(tx, input.journeyId, now);
    return { status: "added" } as const;
  });
}

export type MoveModuleResult =
  | { status: "moved" }
  | { status: "invalid_position" }
  | { status: "not_found" };

/**
 * Moves a Module of the Journey to `toIndex` (from 0) in `toPhaseId`, which
 * may be the Phase it is already in. An index past the end puts it last. An
 * index that is not a whole number (NaN, a fraction, infinity) is refused.
 */
export async function moveModule(
  db: Database,
  learner: Learner,
  now: Date,
  input: {
    journeyId: string;
    moduleId: string;
    toPhaseId: string;
    toIndex: number;
  },
): Promise<MoveModuleResult> {
  if (
    !isCatalogId(input.journeyId) ||
    !isCatalogId(input.moduleId) ||
    !isCatalogId(input.toPhaseId)
  ) {
    return { status: "not_found" };
  }
  if (!Number.isInteger(input.toIndex)) return { status: "invalid_position" };

  return db.transaction(async (tx) => {
    if (
      !(await lockJourney(tx, learner, input.journeyId)) ||
      !(await phaseBelongsToJourney(tx, input.journeyId, input.toPhaseId))
    ) {
      return { status: "not_found" } as const;
    }
    const [moving] = await tx
      .select({
        id: phaseModule.id,
        phaseId: phaseModule.phaseId,
        position: phaseModule.position,
      })
      .from(phaseModule)
      .where(
        and(
          eq(phaseModule.journeyId, input.journeyId),
          eq(phaseModule.moduleId, input.moduleId),
        ),
      );
    if (!moving) return { status: "not_found" } as const;

    const source = await modulesOf(tx, moving.phaseId);
    if (moving.phaseId === input.toPhaseId) {
      const from = source.findIndex((item) => item.id === moving.id);
      await writePositions(
        tx,
        phaseModule,
        reordered(source, from, input.toIndex),
      );
    } else {
      await tx
        .update(phaseModule)
        .set({ phaseId: input.toPhaseId })
        .where(eq(phaseModule.id, moving.id));
      const target = await modulesOf(tx, input.toPhaseId);
      // The moved row is already in `target`; place it where it was asked.
      const from = target.findIndex((item) => item.id === moving.id);
      await writePositions(
        tx,
        phaseModule,
        reordered(target, from, input.toIndex),
      );
      await writePositions(
        tx,
        phaseModule,
        source.filter((item) => item.id !== moving.id),
      );
    }

    await touchJourney(tx, input.journeyId, now);
    return { status: "moved" } as const;
  });
}

export type RemoveModuleResult =
  { status: "removed" } | { status: "not_found" };

/** Takes a Module out of the Journey. It stays in the Catalog. */
export async function removeModule(
  db: Database,
  learner: Learner,
  now: Date,
  input: { journeyId: string; moduleId: string },
): Promise<RemoveModuleResult> {
  if (!isCatalogId(input.journeyId) || !isCatalogId(input.moduleId)) {
    return { status: "not_found" };
  }

  return db.transaction(async (tx) => {
    if (!(await lockJourney(tx, learner, input.journeyId))) {
      return { status: "not_found" } as const;
    }
    const [removed] = await tx
      .delete(phaseModule)
      .where(
        and(
          eq(phaseModule.journeyId, input.journeyId),
          eq(phaseModule.moduleId, input.moduleId),
        ),
      )
      .returning({ phaseId: phaseModule.phaseId });
    if (!removed) return { status: "not_found" } as const;

    await writePositions(tx, phaseModule, await modulesOf(tx, removed.phaseId));
    await touchJourney(tx, input.journeyId, now);
    return { status: "removed" } as const;
  });
}
