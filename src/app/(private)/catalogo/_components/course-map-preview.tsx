import { ChevronDownIcon, TriangleAlertIcon } from "lucide-react";

import { formatCount } from "@/lib/format-count";
import { formatDurationSeconds } from "@/lib/format-duration-seconds";
import type { CoursePreview } from "@/server/application/preview-course-map";

import { describeTotals } from "./describe-totals";
import { formatLessonTypeCounts } from "./lesson-type-count";

/**
 * A preview as sent to the browser: the list of videos without a duration is
 * cut to what the screen shows, with the full count beside it.
 */
export type TCourseMapPreviewData = CoursePreview & {
  videosWithoutDurationCount: number;
};

export interface ICourseMapPreviewProps {
  preview: TCourseMapPreviewData;
}

/** Sections open by default only while the structure stays short. */
const OPEN_ALL_UP_TO_MODULES = 20;

/** What importing a Course Map would add to the Catalog. */
export function CourseMapPreview({ preview }: ICourseMapPreviewProps) {
  const openAll = preview.modules <= OPEN_ALL_UP_TO_MODULES;
  const missing = preview.videosWithoutDuration;
  const missingCount = preview.videosWithoutDurationCount;

  return (
    <section
      aria-labelledby="preview-title"
      className="flex flex-col gap-5 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">Pré-visualização</p>
        <h2 id="preview-title" className="font-semibold text-xl leading-snug">
          {preview.title}
        </h2>
        <p className="text-muted-foreground text-sm">{preview.host}</p>
      </div>

      {preview.completeness === "partial" ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Mapa parcial: ele traz só alguns módulos do curso.
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Seções" value={preview.sections.toLocaleString("pt-BR")} />
        <Stat label="Módulos" value={preview.modules.toLocaleString("pt-BR")} />
        <Stat label="Aulas" value={preview.lessons.toLocaleString("pt-BR")} />
        <Stat
          label="Horas de vídeo"
          value={formatDurationSeconds(preview.videoDurationSeconds)}
        />
      </dl>
      <p className="text-muted-foreground text-sm">
        {formatLessonTypeCounts(preview.lessonsByType)}
      </p>

      {missingCount > 0 ? (
        <div
          role="note"
          className="flex flex-col gap-2 rounded-lg border border-xp/40 bg-xp-muted/40 p-4 text-sm"
        >
          <p className="flex items-center gap-2 font-medium">
            <TriangleAlertIcon aria-hidden="true" className="size-4 text-xp" />
            {formatCount(
              missingCount,
              "vídeo sem duração",
              "vídeos sem duração",
            )}
          </p>
          <p className="text-muted-foreground">
            A plataforma não informou a duração. Eles valem XP fixo e não somam
            tempo de estudo.
          </p>
          <ul className="flex flex-col gap-1">
            {missing.map((video, index) => (
              // The list never reorders, and titles may repeat.
              // biome-ignore lint/suspicious/noArrayIndexKey: static list
              <li key={index}>
                <span className="text-muted-foreground">
                  {video.moduleTitle} ›{" "}
                </span>
                {video.lessonTitle}
              </li>
            ))}
          </ul>
          {missingCount > missing.length ? (
            <p className="text-muted-foreground">
              e mais{" "}
              {formatCount(missingCount - missing.length, "vídeo", "vídeos")}.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">Estrutura</h3>
        {preview.structure.map((section, index) => (
          <details
            // biome-ignore lint/suspicious/noArrayIndexKey: static list, titles may repeat
            key={index}
            open={openAll || index === 0}
            className="group/section rounded-lg border"
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 rounded-lg outline-none transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1 font-medium">
                {section.title ?? "Módulos"}
              </span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {formatCount(section.modules.length, "módulo", "módulos")}
              </span>
              <ChevronDownIcon
                aria-hidden="true"
                className="size-4 shrink-0 transition-transform group-open/section:rotate-180"
              />
            </summary>
            <ol className="flex flex-col border-t px-4 py-2">
              {section.modules.map((module, moduleIndex) => (
                <li
                  // biome-ignore lint/suspicious/noArrayIndexKey: static list, titles may repeat
                  key={moduleIndex}
                  // Off-screen rows skip layout and paint in large maps.
                  className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-sm [contain-intrinsic-size:auto_2rem] [content-visibility:auto]"
                >
                  <span className="min-w-0">{module.title}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {describeTotals(module)}
                  </span>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-muted px-3 py-2.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-semibold text-lg tabular-nums">{value}</dd>
    </div>
  );
}
