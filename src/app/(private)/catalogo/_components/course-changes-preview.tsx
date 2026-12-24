import { ChevronDownIcon } from "lucide-react";

import { formatCount } from "@/lib/format-count";
import type {
  ChangeKind,
  CourseChanges,
} from "@/server/application/plan-course-update";
import {
  changeGroupNote,
  changeGroupTitle,
  describeChangedFields,
} from "./describe-course-change";
import type { TCourseChangeGroup } from "./group-course-changes";

/** A re-import's changes as sent to the browser, grouped and cut. */
export type TCourseChangesData = {
  courseId: string;
  /** The Course's title in the Catalog before the re-import. */
  title: string;
  /** The Course is archived: the re-import updates it and it stays archived. */
  archived: boolean;
  completeness: CourseChanges["completeness"];
  course: CourseChanges["course"];
  hasChanges: boolean;
  groups: TCourseChangeGroup[];
  /** Sent back with the confirmation, so only this plan is applied. */
  fingerprint?: string;
};

export interface ICourseChangesPreviewProps {
  update: TCourseChangesData;
  /** "Pré-visualização" before confirming, "Atualização" after. */
  eyebrow: string;
}

const LESSON_KIND_LABEL: Record<ChangeKind, [string, string]> = {
  added: ["nova", "novas"],
  changed: ["alterada", "alteradas"],
  restored: ["volta", "voltam"],
  archived: ["arquivada", "arquivadas"],
  removed: ["removida", "removidas"],
};

/** Groups open by default only while the list stays short. */
const OPEN_ALL_UP_TO_GROUPS = 4;

/** What re-importing a Course changes in the Catalog, by kind of change. */
export function CourseChangesPreview({
  update,
  eyebrow,
}: ICourseChangesPreviewProps) {
  const lessonGroups = update.groups.filter(
    (group) => group.level === "lessons",
  );
  const courseChange = describeChangedFields(update.course.fields);
  const openAll = update.groups.length <= OPEN_ALL_UP_TO_GROUPS;

  return (
    <section
      aria-labelledby="changes-title"
      className="flex flex-col gap-5 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">{eyebrow}</p>
        <h2 id="changes-title" className="font-semibold text-xl leading-snug">
          {update.course.title}
        </h2>
        {update.course.previousTitle ? (
          <p className="text-muted-foreground text-sm">
            Antes: {update.course.previousTitle}
          </p>
        ) : null}
      </div>

      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        Este curso já está no seu catálogo. Aulas, módulos e seções são
        reconhecidos pelo identificador da plataforma, então as aulas concluídas
        e o seu XP continuam como estão.
        {update.completeness === "partial"
          ? " Mapa parcial: os módulos que ele não traz ficam como estão."
          : null}
      </p>

      {update.archived ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Este curso está arquivado e continua arquivado depois da atualização.
          Para voltar a vê-lo no catálogo, restaure o curso na página dele.
        </p>
      ) : null}

      {update.hasChanges ? null : (
        <p className="font-medium">Nada mudou desde a última importação.</p>
      )}

      {courseChange ? (
        <p className="text-sm">
          <span className="font-medium">Curso:</span> {courseChange}
          {update.course.fields.includes("order") ? " dos módulos" : null}
        </p>
      ) : null}

      {lessonGroups.length > 0 ? (
        <p className="text-muted-foreground text-sm tabular-nums">
          {lessonGroups
            .map((group) => {
              const [singular, plural] = LESSON_KIND_LABEL[group.kind];
              return formatCount(
                group.count,
                `aula ${singular}`,
                `aulas ${plural}`,
              );
            })
            .join(" · ")}
        </p>
      ) : null}

      {update.groups.length > 0 ? (
        <div className="flex flex-col gap-3">
          {update.groups.map((group, index) => (
            <ChangeGroup
              key={`${group.level}-${group.kind}`}
              group={group}
              open={openAll || index === 0}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ChangeGroup({
  group,
  open,
}: {
  group: TCourseChangeGroup;
  open: boolean;
}) {
  const note = changeGroupNote(group.level, group.kind);

  return (
    <details open={open} className="group/changes rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 rounded-lg outline-none transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 font-medium">
          {changeGroupTitle(group.level, group.kind)}
        </span>
        <span className="text-muted-foreground text-xs tabular-nums">
          {group.count.toLocaleString("pt-BR")}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-open/changes:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-2 border-t px-4 py-2">
        {note ? <p className="text-muted-foreground text-sm">{note}</p> : null}
        <ul className="flex flex-col">
          {group.items.map((item, index) => {
            const fields = describeChangedFields(item.fields);
            return (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: static list, titles may repeat
                key={index}
                className="flex flex-col py-1 text-sm [contain-intrinsic-size:auto_2rem] [content-visibility:auto]"
              >
                <span>
                  {item.moduleTitle ? (
                    <span className="text-muted-foreground">
                      {item.moduleTitle} ›{" "}
                    </span>
                  ) : null}
                  {item.title}
                </span>
                {item.previousTitle || fields ? (
                  <span className="text-muted-foreground text-xs">
                    {[
                      item.previousTitle
                        ? `antes: ${item.previousTitle}`
                        : null,
                      fields,
                    ]
                      .filter((part) => part !== null)
                      .join(" · ")}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
        {group.count > group.items.length ? (
          <p className="text-muted-foreground text-sm">
            e mais {(group.count - group.items.length).toLocaleString("pt-BR")}.
          </p>
        ) : null}
      </div>
    </details>
  );
}
