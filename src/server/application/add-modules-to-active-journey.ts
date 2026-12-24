import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  journey,
  phase,
  phaseModule,
} from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import { touchJourney } from "./journey-edit";
import type { Learner } from "./learner";

export type AddModulesInput = {
  /** The Course the Modules belong to. The new Phase is named after it. */
  courseId: string;
  /** Modules of that Course, in the order they should appear. */
  moduleIds: string[];
};

export type AddModulesResult =
  | { status: "added"; journeyId: string; modules: number }
  | { status: "no_active_journey" }
  /** None of the Modules is in the Catalog or out of the Journey. */
  | { status: "nothing_to_add" };

/**
 * Adds Modules to the Active Journey in a new Phase at its end, leaving every
 * other Phase as it is. A re-import offers its new Modules this way rather
 * than slipping them into a Journey. Modules the Journey already holds, or
 * that are not in the Learner's Catalog, are skipped.
 */
export async function addModulesToActiveJourney(
  db: Database,
  learner: Learner,
  now: Date,
  input: AddModulesInput,
): Promise<AddModulesResult> {
  const requested = [...new Set(input.moduleIds)].filter(isCatalogId);
  if (!isCatalogId(input.courseId)) return { status: "nothing_to_add" };

  return db.transaction(async (tx) => {
    const [active] = await tx
      .select({ id: journey.id })
      .from(journey)
      .where(and(eq(journey.learnerId, learner.id), eq(journey.active, true)))
      .for("update");
    if (!active) return { status: "no_active_journey" } as const;
    if (requested.length === 0) return { status: "nothing_to_add" } as const;

    const [owned, held] = await Promise.all([
      tx
        .select({ id: courseModule.id, courseTitle: course.title })
        .from(courseModule)
        .innerJoin(course, eq(course.id, courseModule.courseId))
        .where(
          and(
            inArray(courseModule.id, requested),
            eq(course.id, input.courseId),
            eq(course.learnerId, learner.id),
            isNull(course.archivedAt),
          ),
        ),
      tx
        .select({ moduleId: phaseModule.moduleId })
        .from(phaseModule)
        .where(
          and(
            eq(phaseModule.journeyId, active.id),
            inArray(phaseModule.moduleId, requested),
          ),
        ),
    ]);
    const ownedIds = new Set(owned.map((row) => row.id));
    const heldIds = new Set(held.map((row) => row.moduleId));
    const moduleIds = requested.filter(
      (id) => ownedIds.has(id) && !heldIds.has(id),
    );
    if (moduleIds.length === 0) return { status: "nothing_to_add" } as const;

    const courseTitle = owned[0]?.courseTitle ?? "";
    const [last] = await tx
      .select({
        position: sql<number>`coalesce(max(${phase.position}), -1)::int`,
      })
      .from(phase)
      .where(eq(phase.journeyId, active.id));
    const [created] = await tx
      .insert(phase)
      .values({
        journeyId: active.id,
        title: `Novidades de ${courseTitle}`,
        position: (last?.position ?? -1) + 1,
      })
      .returning({ id: phase.id });
    if (!created) throw new Error("The Phase was not saved");

    await tx.insert(phaseModule).values(
      moduleIds.map((moduleId, position) => ({
        phaseId: created.id,
        journeyId: active.id,
        moduleId,
        position,
      })),
    );
    await touchJourney(tx, active.id, now);
    return {
      status: "added",
      journeyId: active.id,
      modules: moduleIds.length,
    } as const;
  });
}
