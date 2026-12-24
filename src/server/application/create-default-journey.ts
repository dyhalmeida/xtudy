import { and, asc, eq, isNull } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  course,
  courseModule,
  courseSection,
  phase,
  phaseModule,
} from "@/server/db/schema";
import { isCatalogId } from "./catalog-ids";
import { insertJourney } from "./journey-edit";
import type { Learner } from "./learner";

export type DefaultJourneyResult =
  | {
      status: "created";
      journeyId: string;
      /** Whether it became the Active Journey: only the Learner's first does. */
      active: boolean;
    }
  | { status: "course_not_found" };

/**
 * Creates the default Journey of a Course in the Learner's Catalog: one Phase
 * per section holding its Modules, and one per Module outside any section,
 * all in Course order (see `planPhases`). Phases are named after their section
 * or Module, and the Journey after the Course.
 *
 * The Learner's first Journey becomes the Active Journey. Later ones are
 * created inactive and never replace it.
 */
export async function createDefaultJourney(
  db: Database,
  learner: Learner,
  now: Date,
  input: { courseId: string },
): Promise<DefaultJourneyResult> {
  if (!isCatalogId(input.courseId)) return { status: "course_not_found" };

  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({ id: course.id, title: course.title })
      .from(course)
      .where(
        and(
          eq(course.id, input.courseId),
          eq(course.learnerId, learner.id),
          // An archived Course takes no new Journey.
          isNull(course.archivedAt),
        ),
      );
    if (!found) return { status: "course_not_found" } as const;

    const created = await insertJourney(tx, learner, found.title, now);
    const { active } = created;

    const [sections, modules] = await Promise.all([
      tx
        .select({ id: courseSection.id, title: courseSection.title })
        .from(courseSection)
        .where(eq(courseSection.courseId, found.id))
        .orderBy(asc(courseSection.position)),
      tx
        .select({
          id: courseModule.id,
          title: courseModule.title,
          sectionId: courseModule.sectionId,
        })
        .from(courseModule)
        .where(eq(courseModule.courseId, found.id))
        .orderBy(asc(courseModule.position)),
    ]);

    const plan = planPhases(sections, modules);
    if (plan.length === 0) return createdResult(created.id, active);

    const phases = await tx
      .insert(phase)
      .values(
        plan.map((item, position) => ({
          journeyId: created.id,
          title: item.title,
          position,
        })),
      )
      .returning({ id: phase.id, position: phase.position });
    const phaseIdAt = new Map(phases.map((row) => [row.position, row.id]));

    // The Modules here come from the Course just checked above. Whatever adds
    // Modules to a Journey later must check that each one belongs to a Course
    // of the same Learner, as `addModule` does: the database does not.
    await tx.insert(phaseModule).values(
      plan.flatMap((item, phasePosition) =>
        item.moduleIds.map((moduleId, position) => ({
          phaseId: phaseIdAt.get(phasePosition) ?? "",
          journeyId: created.id,
          moduleId,
          position,
        })),
      ),
    );

    return createdResult(created.id, active);
  });
}

function createdResult(journeyId: string, active: boolean) {
  return { status: "created", journeyId, active } as const;
}

/**
 * One Phase per section, holding its Modules, and one Phase per Module that
 * belongs to no section (a Course without sections, or one a re-import left
 * with Modules outside them). Phases follow Course order: a section sits
 * where its first Module does, so no Module is lost or moved. Sections without
 * Modules make no Phase.
 */
function planPhases(
  sections: { id: string; title: string }[],
  modules: { id: string; title: string; sectionId: string | null }[],
): { title: string; moduleIds: string[] }[] {
  const titleOfSection = new Map(sections.map((item) => [item.id, item.title]));
  const plan: { title: string; moduleIds: string[] }[] = [];
  const phaseOfSection = new Map<string, { moduleIds: string[] }>();
  // Modules arrive in Course order.
  for (const item of modules) {
    const sectionTitle = item.sectionId
      ? titleOfSection.get(item.sectionId)
      : undefined;
    if (!item.sectionId || sectionTitle === undefined) {
      plan.push({ title: item.title, moduleIds: [item.id] });
      continue;
    }
    const existing = phaseOfSection.get(item.sectionId);
    if (existing) {
      existing.moduleIds.push(item.id);
      continue;
    }
    const created = { title: sectionTitle, moduleIds: [item.id] };
    phaseOfSection.set(item.sectionId, created);
    plan.push(created);
  }
  return plan;
}
