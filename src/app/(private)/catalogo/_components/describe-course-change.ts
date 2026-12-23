import type {
  ChangedField,
  ChangeKind,
} from "@/server/application/plan-course-update";

import type { TChangeLevel } from "./group-course-changes";

const GROUP_TITLE: Record<TChangeLevel, Record<ChangeKind, string>> = {
  sections: {
    added: "Seções novas",
    changed: "Seções alteradas",
    restored: "Seções que voltam",
    archived: "Seções arquivadas",
    removed: "Seções removidas",
  },
  modules: {
    added: "Módulos novos",
    changed: "Módulos alterados",
    restored: "Módulos que voltam",
    archived: "Módulos arquivados",
    removed: "Módulos removidos",
  },
  lessons: {
    added: "Aulas novas",
    changed: "Aulas alteradas",
    restored: "Aulas que voltam",
    archived: "Aulas arquivadas",
    removed: "Aulas removidas",
  },
};

/** What each kind of change means for the Learner, when it needs saying. */
const GROUP_NOTE: Partial<
  Record<TChangeLevel, Partial<Record<ChangeKind, string>>>
> = {
  modules: {
    added: "Ficam fora das suas jornadas até você adicioná-los.",
    archived:
      "Saíram da plataforma, mas ficam para guardar as aulas concluídas.",
    removed: "Saem também das jornadas em que estavam.",
  },
  lessons: {
    restored: "Voltaram à plataforma e continuam concluídas.",
    archived: "Saíram da plataforma. A conclusão e o XP continuam seus.",
    removed: "Saíram da plataforma e você não as tinha concluído.",
  },
};

const FIELD_LABEL: Record<ChangedField, string> = {
  title: "título",
  url: "link",
  type: "tipo",
  group: "grupo",
  duration: "duração",
  module: "módulo",
  section: "seção",
  order: "ordem",
};

/** "Aulas arquivadas", the heading of a group of changes. */
export function changeGroupTitle(
  level: TChangeLevel,
  kind: ChangeKind,
): string {
  return GROUP_TITLE[level][kind];
}

/** A short explanation of a group of changes, or null. */
export function changeGroupNote(
  level: TChangeLevel,
  kind: ChangeKind,
): string | null {
  return GROUP_NOTE[level]?.[kind] ?? null;
}

/** "muda título e duração", or null when nothing is listed. */
export function describeChangedFields(fields: ChangedField[]): string | null {
  if (fields.length === 0) return null;
  const labels = fields.map((field) => FIELD_LABEL[field]);
  const last = labels.pop();
  return labels.length === 0
    ? `muda ${last}`
    : `muda ${labels.join(", ")} e ${last}`;
}
