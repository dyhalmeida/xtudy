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
 * per section, in order, holding that section's Modules in order, or one Phase
 * per Module when the Course has no sections. Phases are named after their
 * section or Module, and the Journey after the Course.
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

    // Modules arrive in Course order, so each group keeps it.
    const plan: { title: string; moduleIds: string[] }[] =
      sections.length === 0
        ? modules.map((item) => ({ title: item.title, moduleIds: [item.id] }))
        : groupBySection(sections, modules);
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

function groupBySection(
  sections: { id: string; title: string }[],
  modules: { id: string; sectionId: string | null }[],
): { title: string; moduleIds: string[] }[] {
  const idsBySection = new Map<string, string[]>();
  for (const item of modules) {
    if (!item.sectionId) continue;
    const list = idsBySection.get(item.sectionId) ?? [];
    list.push(item.id);
    idsBySection.set(item.sectionId, list);
  }
  return sections.map((section) => ({
    title: section.title,
    moduleIds: idsBySection.get(section.id) ?? [],
  }));
}
