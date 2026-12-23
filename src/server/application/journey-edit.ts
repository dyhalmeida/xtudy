import { and, eq, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  journey,
  learner as learnerTable,
  type phase,
  type phaseModule,
} from "@/server/db/schema";
import type { Learner } from "./learner";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Serializes the changes that decide which Journey is active: creating,
 * activating and deleting Journeys of one Learner wait for each other, so
 * the "exactly one active" rule never depends on who commits first.
 */
export async function lockLearner(
  tx: Transaction,
  learner: Learner,
): Promise<void> {
  await tx
    .select({ id: learnerTable.id })
    .from(learnerTable)
    .where(eq(learnerTable.id, learner.id))
    .for("update");
}

/**
 * Inserts a Journey for the Learner. The Learner's first one is the Active
 * Journey and later ones never replace it. Locks the Learner first.
 */
export async function insertJourney(
  tx: Transaction,
  learner: Learner,
  title: string,
  now: Date,
): Promise<{ id: string; active: boolean }> {
  await lockLearner(tx, learner);
  const [existing] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(journey)
    .where(eq(journey.learnerId, learner.id));
  const active = (existing?.count ?? 0) === 0;

  const [created] = await tx
    .insert(journey)
    .values({
      learnerId: learner.id,
      title,
      active,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: journey.id });
  if (!created) throw new Error("The Journey was not saved");
  return { id: created.id, active };
}

/**
 * Locks one Journey of the Learner for editing, so edits of the same Journey
 * run one after the other. False when the Learner has no such Journey.
 */
export async function lockJourney(
  tx: Transaction,
  learner: Learner,
  journeyId: string,
): Promise<boolean> {
  const [found] = await tx
    .select({ id: journey.id })
    .from(journey)
    .where(and(eq(journey.id, journeyId), eq(journey.learnerId, learner.id)))
    .for("update");
  return found !== undefined;
}

/** Marks the Journey as edited, which orders it among the recent ones. */
export async function touchJourney(
  tx: Transaction,
  journeyId: string,
  now: Date,
): Promise<void> {
  await tx
    .update(journey)
    .set({ updatedAt: now })
    .where(eq(journey.id, journeyId));
}

/**
 * Moves one item of an ordered list to `toIndex`, clamped to the list. An
 * index that is not a number leaves the item where it is.
 */
export function reordered<Item>(
  items: readonly Item[],
  from: number,
  toIndex: number,
): Item[] {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  const target = Number.isNaN(toIndex) ? from : toIndex;
  next.splice(Math.min(Math.max(target, 0), next.length), 0, moved);
  return next;
}

/**
 * Numbers the rows 0, 1, 2… in the given order, writing only those whose
 * position changes, in one statement.
 */
export async function writePositions(
  tx: Transaction,
  table: typeof phase | typeof phaseModule,
  ordered: readonly { id: string; position: number }[],
): Promise<void> {
  const changed = ordered.flatMap((row, position) =>
    row.position === position ? [] : [{ id: row.id, position }],
  );
  if (changed.length === 0) return;

  await tx.execute(
    sql`update ${table} as target set "position" = changes.position
      from (values ${sql.join(
        changed.map((row) => sql`(${row.id}::uuid, ${row.position}::int)`),
        sql`, `,
      )}) as changes(id, position)
      where target.id = changes.id`,
  );
}
