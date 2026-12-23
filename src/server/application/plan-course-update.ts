import type { CourseMap, LessonType } from "@/lib/course-map/schema";

// Re-import, step one: compare a Course in the Catalog with a newer Course Map
// of it and decide every change, without touching the database. The preview
// shows the plan's changes and the confirmation writes its rows, so both
// always agree.
//
// Items are matched by `sourceId` within the Course, so a Lesson renamed or
// moved to another Module keeps its row and so its Lesson Completion.
//
// - A Lesson missing from the map leaves the Course when its Module is in the
//   map (a Module in a map is always whole) or when the map is complete. It is
//   archived when it has a Lesson Completion and deleted otherwise. An
//   Archived Lesson that comes back becomes active again.
// - A Module that leaves the Course is deleted, unless Archived Lessons remain
//   in it: then it stays where it was, holding only them, and counts as
//   archived. A section follows the same rule with its Modules.
// - A partial map leaves every Module it does not list as it is, except for
//   the Lessons it moves into a listed Module.
// - Items that stay but are not in the map keep their place after the item
//   that preceded them, so importing the same map again changes nothing.

/** The Course as it is in the Catalog, with what a re-import needs. */
export type CourseSnapshot = {
  title: string;
  url: string;
  sections: SnapshotSection[];
  /** In Course order. */
  modules: SnapshotModule[];
  /** In Course order: by Module, then by position. */
  lessons: SnapshotLesson[];
};

export type SnapshotSection = {
  id: string;
  sourceId: string;
  title: string;
  position: number;
};

export type SnapshotModule = {
  id: string;
  sourceId: string;
  title: string;
  position: number;
  sectionId: string | null;
};

export type SnapshotLesson = {
  id: string;
  sourceId: string;
  moduleId: string;
  title: string;
  type: LessonType;
  url: string;
  groupLabel: string | null;
  durationSeconds: number | null;
  position: number;
  archivedAt: Date | null;
  /** Whether the Learner has a Lesson Completion for it. */
  completed: boolean;
};

export type ChangeKind =
  "added" | "changed" | "archived" | "restored" | "removed";

export type ChangedField =
  | "title"
  | "url"
  | "type"
  | "group"
  | "duration"
  /** A Lesson moved to another Module. */
  | "module"
  /** A Module moved to another section. */
  | "section"
  /** The order of the Modules or sections of a Course, or of a Module's Lessons. */
  | "order";

export type CourseItemChange = {
  kind: ChangeKind;
  title: string;
  /** The title before the re-import, when it changed. */
  previousTitle: string | null;
  /** What changed, for `changed` and `restored` items. */
  fields: ChangedField[];
  /** For a Lesson: the Module it ends up in, or left from. */
  moduleTitle: string | null;
};

/** Everything a re-import changes, for the Learner to review. */
export type CourseChanges = {
  completeness: CourseMap["completeness"];
  course: {
    title: string;
    previousTitle: string | null;
    fields: ChangedField[];
  };
  sections: CourseItemChange[];
  modules: CourseItemChange[];
  lessons: CourseItemChange[];
  /** False when the Catalog already matches the map: confirming writes nothing. */
  hasChanges: boolean;
};

export type PlannedSection = {
  sourceId: string;
  title: string;
  position: number;
};

export type PlannedModule = {
  sourceId: string;
  title: string;
  position: number;
  sectionSourceId: string | null;
};

export type PlannedLesson = {
  sourceId: string;
  moduleSourceId: string;
  title: string;
  type: LessonType;
  url: string;
  groupLabel: string | null;
  durationSeconds: number | null;
  position: number;
  /** Whether the Lesson is an Archived Lesson after the re-import. */
  archived: boolean;
};

/** Rows to write. Updates hold whole rows, and only those that differ. */
export type CourseUpdatePlan = {
  course: { title: string; url: string } | null;
  sections: RowChanges<PlannedSection>;
  modules: RowChanges<PlannedModule>;
  lessons: RowChanges<PlannedLesson> & {
    /** When each archived Lesson was archived, kept for those already so. */
    archivedAt: Map<string, Date | null>;
  };
  changes: CourseChanges;
};

export type RowChanges<T> = {
  insert: T[];
  update: (T & { id: string })[];
  /** Row ids. */
  remove: string[];
};

export function planCourseUpdate(
  snapshot: CourseSnapshot,
  map: CourseMap,
  now: Date,
): CourseUpdatePlan {
  const complete = map.completeness === "complete";

  const sectionById = new Map(snapshot.sections.map((row) => [row.id, row]));
  const moduleById = new Map(snapshot.modules.map((row) => [row.id, row]));
  const moduleBySource = new Map(
    snapshot.modules.map((row) => [row.sourceId, row]),
  );
  const lessonBySource = new Map(
    snapshot.lessons.map((row) => [row.sourceId, row]),
  );
  const sourceOfModule = (id: string): string =>
    moduleById.get(id)?.sourceId ?? "";
  const sourceOfSection = (id: string | null): string | null =>
    id === null ? null : (sectionById.get(id)?.sourceId ?? null);

  const mapModuleIds = new Set(map.modules.map((item) => item.sourceId));
  const mapLessonIds = new Set(
    map.modules.flatMap((item) => item.lessons.map((entry) => entry.sourceId)),
  );
  const mapSectionOfModule = new Map<string, string>();
  for (const section of map.sections ?? []) {
    for (const moduleId of section.moduleIds) {
      mapSectionOfModule.set(moduleId, section.sourceId);
    }
  }

  // Lessons. Those in the map take their place there; the others either stay
  // in their Module as they are, stay archived, or leave the Course.
  type LessonFate = "kept" | "archived" | "removed";
  const fateOf = new Map<string, LessonFate>();
  for (const row of snapshot.lessons) {
    if (mapLessonIds.has(row.sourceId)) continue;
    const moduleListed = mapModuleIds.has(sourceOfModule(row.moduleId));
    if (!complete && !moduleListed) fateOf.set(row.sourceId, "kept");
    else fateOf.set(row.sourceId, row.completed ? "archived" : "removed");
  }

  const oldLessonOrder = new Map<string, string[]>();
  for (const row of snapshot.lessons) {
    const moduleSource = sourceOfModule(row.moduleId);
    const list = oldLessonOrder.get(moduleSource) ?? [];
    list.push(row.sourceId);
    oldLessonOrder.set(moduleSource, list);
  }
  const staying = (sourceId: string): boolean => {
    const fate = fateOf.get(sourceId);
    return fate === "kept" || fate === "archived";
  };
  const lessonOrder = new Map<string, string[]>();
  for (const item of map.modules) {
    lessonOrder.set(
      item.sourceId,
      mergeKept(
        oldLessonOrder.get(item.sourceId) ?? [],
        item.lessons.map((entry) => entry.sourceId),
        staying,
      ),
    );
  }
  for (const row of snapshot.modules) {
    if (mapModuleIds.has(row.sourceId)) continue;
    const kept = (oldLessonOrder.get(row.sourceId) ?? []).filter(staying);
    if (kept.length > 0) lessonOrder.set(row.sourceId, kept);
  }

  // Modules: those of the map in its order, and those that stay without being
  // in it after their former neighbour.
  const keptModules = new Set(
    snapshot.modules
      .filter(
        (row) =>
          !mapModuleIds.has(row.sourceId) && lessonOrder.has(row.sourceId),
      )
      .map((row) => row.sourceId),
  );
  const moduleOrder = mergeKept(
    snapshot.modules.map((row) => row.sourceId),
    map.modules.map((item) => item.sourceId),
    (sourceId) => keptModules.has(sourceId),
  );
  const sectionOfModule = (sourceId: string): string | null => {
    const existing = moduleBySource.get(sourceId);
    if (!mapModuleIds.has(sourceId)) {
      return sourceOfSection(existing?.sectionId ?? null);
    }
    if (map.sections) return mapSectionOfModule.get(sourceId) ?? null;
    // A partial map without sections says nothing about them.
    return complete ? null : sourceOfSection(existing?.sectionId ?? null);
  };

  // Sections: those of the map, and those still holding a Module.
  const mapSectionIds = new Set(
    (map.sections ?? []).map((section) => section.sourceId),
  );
  const heldSections = new Set(
    moduleOrder.flatMap((sourceId) => sectionOfModule(sourceId) ?? []),
  );
  const sectionOrder = mergeKept(
    snapshot.sections.map((row) => row.sourceId),
    (map.sections ?? []).map((section) => section.sourceId),
    (sourceId) => !mapSectionIds.has(sourceId) && heldSections.has(sourceId),
  );

  // The planned rows.
  const mapModuleBySource = new Map(
    map.modules.map((item) => [item.sourceId, item]),
  );
  const mapLessonBySource = new Map(
    map.modules.flatMap((item) =>
      item.lessons.map((entry) => [entry.sourceId, entry] as const),
    ),
  );
  const mapSectionBySource = new Map(
    (map.sections ?? []).map((section) => [section.sourceId, section]),
  );
  const sectionBySource = new Map(
    snapshot.sections.map((row) => [row.sourceId, row]),
  );

  const plannedSections: PlannedSection[] = sectionOrder.map(
    (sourceId, position) => ({
      sourceId,
      title:
        mapSectionBySource.get(sourceId)?.title ??
        sectionBySource.get(sourceId)?.title ??
        "",
      position,
    }),
  );
  const plannedModules: PlannedModule[] = moduleOrder.map(
    (sourceId, position) => ({
      sourceId,
      title:
        mapModuleBySource.get(sourceId)?.title ??
        moduleBySource.get(sourceId)?.title ??
        "",
      position,
      sectionSourceId: sectionOfModule(sourceId),
    }),
  );
  const plannedLessons: PlannedLesson[] = moduleOrder.flatMap((moduleSource) =>
    (lessonOrder.get(moduleSource) ?? []).map((sourceId, position) => {
      const fresh = mapLessonBySource.get(sourceId);
      if (fresh) {
        return {
          sourceId,
          moduleSourceId: moduleSource,
          title: fresh.title,
          type: fresh.type,
          url: fresh.url,
          groupLabel: fresh.group ?? null,
          durationSeconds:
            fresh.type === "video" ? (fresh.durationSeconds ?? null) : null,
          position,
          archived: false,
        };
      }
      const row = lessonBySource.get(sourceId);
      if (!row) throw new Error(`Lesson ${sourceId} is in no list`);
      return {
        sourceId,
        moduleSourceId: moduleSource,
        title: row.title,
        type: row.type,
        url: row.url,
        groupLabel: row.groupLabel,
        durationSeconds: row.durationSeconds,
        position,
        archived:
          row.archivedAt !== null || fateOf.get(sourceId) === "archived",
      };
    }),
  );

  // Rows to write.
  const sections = diffRows(
    plannedSections,
    snapshot.sections,
    (planned, row) =>
      planned.title === row.title && planned.position === row.position,
  );
  const modules = diffRows(
    plannedModules,
    snapshot.modules,
    (planned, row) =>
      planned.title === row.title &&
      planned.position === row.position &&
      planned.sectionSourceId === sourceOfSection(row.sectionId),
  );
  const lessons = diffRows(
    plannedLessons,
    snapshot.lessons,
    (planned, row) =>
      planned.moduleSourceId === sourceOfModule(row.moduleId) &&
      planned.title === row.title &&
      planned.type === row.type &&
      planned.url === row.url &&
      planned.groupLabel === row.groupLabel &&
      planned.durationSeconds === row.durationSeconds &&
      planned.position === row.position &&
      planned.archived === (row.archivedAt !== null),
  );
  const archivedAt = new Map<string, Date | null>();
  for (const planned of plannedLessons) {
    const row = lessonBySource.get(planned.sourceId);
    archivedAt.set(
      planned.sourceId,
      planned.archived ? (row?.archivedAt ?? now) : null,
    );
  }
  for (const row of lessons.removedRows) {
    if (row.completed) {
      // A Lesson Completion would block the delete anyway: fail early.
      throw new Error(`Completed Lesson ${row.sourceId} cannot be removed`);
    }
  }

  // What the Learner reviews.
  const plannedModuleBySource = new Map(
    plannedModules.map((row) => [row.sourceId, row]),
  );
  const plannedLessonBySource = new Map(
    plannedLessons.map((row) => [row.sourceId, row]),
  );
  const titleOfModule = (sourceId: string): string =>
    plannedModuleBySource.get(sourceId)?.title ??
    moduleBySource.get(sourceId)?.title ??
    "";

  const lessonChanges: CourseItemChange[] = [];
  for (const planned of plannedLessons) {
    const row = lessonBySource.get(planned.sourceId);
    const moduleTitle = titleOfModule(planned.moduleSourceId);
    if (!row) {
      lessonChanges.push(change("added", planned.title, null, [], moduleTitle));
      continue;
    }
    const fields: ChangedField[] = [];
    if (planned.title !== row.title) fields.push("title");
    if (planned.type !== row.type) fields.push("type");
    if (planned.url !== row.url) fields.push("url");
    if (planned.groupLabel !== row.groupLabel) fields.push("group");
    if (planned.durationSeconds !== row.durationSeconds)
      fields.push("duration");
    if (planned.moduleSourceId !== sourceOfModule(row.moduleId)) {
      fields.push("module");
    }
    const wasArchived = row.archivedAt !== null;
    const previousTitle = fields.includes("title") ? row.title : null;
    if (wasArchived && !planned.archived) {
      lessonChanges.push(
        change("restored", planned.title, previousTitle, fields, moduleTitle),
      );
    } else if (!wasArchived && planned.archived) {
      lessonChanges.push(
        change("archived", planned.title, null, [], moduleTitle),
      );
    } else if (fields.length > 0) {
      lessonChanges.push(
        change("changed", planned.title, previousTitle, fields, moduleTitle),
      );
    }
  }
  for (const row of lessons.removedRows) {
    lessonChanges.push(
      change(
        "removed",
        row.title,
        null,
        [],
        moduleById.get(row.moduleId)?.title ?? null,
      ),
    );
  }

  const archivedModule = (lessonSources: string[]): boolean =>
    lessonSources.length > 0 &&
    lessonSources.every(
      (sourceId) => plannedLessonBySource.get(sourceId)?.archived === true,
    );
  const wasArchivedModule = new Set(
    snapshot.modules
      .filter((row) => {
        const sources = oldLessonOrder.get(row.sourceId) ?? [];
        return (
          sources.length > 0 &&
          sources.every(
            (sourceId) => lessonBySource.get(sourceId)?.archivedAt != null,
          )
        );
      })
      .map((row) => row.sourceId),
  );
  const isArchivedModule = new Set(
    moduleOrder.filter((sourceId) =>
      archivedModule(lessonOrder.get(sourceId) ?? []),
    ),
  );

  const moduleChanges: CourseItemChange[] = [];
  for (const planned of plannedModules) {
    const row = moduleBySource.get(planned.sourceId);
    if (!row) {
      moduleChanges.push(change("added", planned.title, null, [], null));
      continue;
    }
    const fields: ChangedField[] = [];
    if (planned.title !== row.title) fields.push("title");
    if (planned.sectionSourceId !== sourceOfSection(row.sectionId)) {
      fields.push("section");
    }
    const before = oldLessonOrder.get(planned.sourceId) ?? [];
    const after = lessonOrder.get(planned.sourceId) ?? [];
    if (orderChanged(before, after)) fields.push("order");
    const previousTitle = fields.includes("title") ? row.title : null;
    const was = wasArchivedModule.has(planned.sourceId);
    const is = isArchivedModule.has(planned.sourceId);
    if (was && !is) {
      moduleChanges.push(
        change("restored", planned.title, previousTitle, fields, null),
      );
    } else if (!was && is) {
      moduleChanges.push(change("archived", planned.title, null, [], null));
    } else if (fields.length > 0) {
      moduleChanges.push(
        change("changed", planned.title, previousTitle, fields, null),
      );
    }
  }
  for (const row of modules.removedRows) {
    moduleChanges.push(change("removed", row.title, null, [], null));
  }

  const modulesOfSection = (
    sectionSource: string,
    list: { sourceId: string; section: string | null }[],
  ): string[] =>
    list
      .filter((item) => item.section === sectionSource)
      .map((item) => item.sourceId);
  const oldModuleSections = snapshot.modules.map((row) => ({
    sourceId: row.sourceId,
    section: sourceOfSection(row.sectionId),
  }));
  const newModuleSections = plannedModules.map((row) => ({
    sourceId: row.sourceId,
    section: row.sectionSourceId,
  }));
  const allArchived = (moduleSources: string[], archived: Set<string>) =>
    moduleSources.length > 0 &&
    moduleSources.every((sourceId) => archived.has(sourceId));

  const sectionChanges: CourseItemChange[] = [];
  for (const planned of plannedSections) {
    const row = sectionBySource.get(planned.sourceId);
    if (!row) {
      sectionChanges.push(change("added", planned.title, null, [], null));
      continue;
    }
    const fields: ChangedField[] = [];
    if (planned.title !== row.title) fields.push("title");
    const was = allArchived(
      modulesOfSection(planned.sourceId, oldModuleSections),
      wasArchivedModule,
    );
    const is = allArchived(
      modulesOfSection(planned.sourceId, newModuleSections),
      isArchivedModule,
    );
    const previousTitle = fields.includes("title") ? row.title : null;
    if (was && !is) {
      sectionChanges.push(
        change("restored", planned.title, previousTitle, fields, null),
      );
    } else if (!was && is) {
      sectionChanges.push(change("archived", planned.title, null, [], null));
    } else if (fields.length > 0) {
      sectionChanges.push(
        change("changed", planned.title, previousTitle, fields, null),
      );
    }
  }
  for (const row of sections.removedRows) {
    sectionChanges.push(change("removed", row.title, null, [], null));
  }

  const courseFields: ChangedField[] = [];
  if (map.course.title !== snapshot.title) courseFields.push("title");
  if (map.course.url !== snapshot.url) courseFields.push("url");
  if (
    orderChanged(
      snapshot.modules.map((row) => row.sourceId),
      moduleOrder,
    ) ||
    orderChanged(
      snapshot.sections.map((row) => row.sourceId),
      sectionOrder,
    )
  ) {
    courseFields.push("order");
  }

  const hasChanges =
    courseFields.length > 0 ||
    sectionChanges.length > 0 ||
    moduleChanges.length > 0 ||
    lessonChanges.length > 0;

  return {
    course:
      courseFields.includes("title") || courseFields.includes("url")
        ? { title: map.course.title, url: map.course.url }
        : null,
    sections: sections.rows,
    modules: modules.rows,
    lessons: { ...lessons.rows, archivedAt },
    changes: {
      completeness: map.completeness,
      course: {
        title: map.course.title,
        previousTitle: courseFields.includes("title") ? snapshot.title : null,
        fields: courseFields,
      },
      sections: sectionChanges,
      modules: moduleChanges,
      lessons: lessonChanges,
      hasChanges,
    },
  };
}

function change(
  kind: ChangeKind,
  title: string,
  previousTitle: string | null,
  fields: ChangedField[],
  moduleTitle: string | null,
): CourseItemChange {
  return { kind, title, previousTitle, fields, moduleTitle };
}

/**
 * The new order of a list: the fresh items in their order, and each kept
 * item that is not among them right after the item that preceded it before.
 * Applied to its own result, it returns the same list.
 */
export function mergeKept(
  before: string[],
  fresh: string[],
  isKept: (item: string) => boolean,
): string[] {
  const freshItems = new Set(fresh);
  const result = [...fresh];
  let anchor = -1;
  for (const item of before) {
    if (freshItems.has(item)) {
      anchor = result.indexOf(item);
    } else if (isKept(item)) {
      result.splice(anchor + 1, 0, item);
      anchor += 1;
    }
  }
  return result;
}

/** Whether the items both lists share appear in another order. */
function orderChanged(before: string[], after: string[]): boolean {
  const inAfter = new Set(after);
  const inBefore = new Set(before);
  const a = before.filter((item) => inAfter.has(item));
  const b = after.filter((item) => inBefore.has(item));
  return a.some((item, index) => item !== b[index]);
}

function diffRows<
  P extends { sourceId: string },
  R extends { id: string; sourceId: string },
>(
  planned: P[],
  existing: R[],
  same: (planned: P, row: R) => boolean,
): { rows: RowChanges<P>; removedRows: R[] } {
  const rowBySource = new Map(existing.map((row) => [row.sourceId, row]));
  const plannedSources = new Set(planned.map((row) => row.sourceId));
  const rows: RowChanges<P> = { insert: [], update: [], remove: [] };
  for (const item of planned) {
    const row = rowBySource.get(item.sourceId);
    if (!row) rows.insert.push(item);
    else if (!same(item, row)) rows.update.push({ ...item, id: row.id });
  }
  const removedRows = existing.filter(
    (row) => !plannedSources.has(row.sourceId),
  );
  rows.remove = removedRows.map((row) => row.id);
  return { rows, removedRows };
}
