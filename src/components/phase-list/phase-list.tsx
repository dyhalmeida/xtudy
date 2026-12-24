import { cn } from "cn";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { LessonRow } from "@/components/lesson-row/lesson-row";
import { ProgressBar } from "@/components/progress-bar/progress-bar";
import { formatStudyTime } from "@/lib/format-study-time";

import type {
  IJourneyLesson,
  IJourneyModule,
  IJourneyPhase,
  ILessonCompletion,
} from "./journey.types";
import { moduleProgress, modulesProgress } from "./lesson-progress";

export interface IPhaseListProps {
  phases: IJourneyPhase[];
  /** Lets the Learner complete the listed Lessons. */
  completion?: ILessonCompletion;
}

export function PhaseList({ phases, completion }: IPhaseListProps) {
  return (
    <ol className="flex flex-col gap-3">
      {phases.map((phase, index) => (
        <li key={phase.id}>
          <PhaseCard phase={phase} number={index + 1} completion={completion} />
        </li>
      ))}
    </ol>
  );
}

function PhaseCard({
  phase,
  number,
  completion,
}: {
  phase: IJourneyPhase;
  number: number;
  completion: ILessonCompletion | undefined;
}) {
  const progress = modulesProgress(phase.modules);
  const isCurrent = phase.status === "current";
  const isDone = phase.status === "done";

  return (
    <details
      open={isCurrent}
      aria-label={`Fase ${number} · ${phase.title}`}
      className={cn(
        "group/phase rounded-xl border bg-card",
        isCurrent
          ? "border-primary shadow-[0_0_0_1px_var(--color-primary)]"
          : null,
      )}
    >
      <summary className="flex cursor-pointer list-none items-center gap-4 rounded-xl p-4 outline-none transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-lg font-semibold tabular-nums",
            isDone || isCurrent
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          {isDone ? <CheckIcon className="size-5" /> : number}
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="font-semibold">
              <span className="text-muted-foreground">Fase {number} · </span>
              {phase.title}
            </h3>
            {isCurrent ? (
              <span className="rounded-full bg-accent px-2 py-0.5 font-medium text-accent-foreground text-xs">
                Você está aqui
              </span>
            ) : null}
            {isDone ? (
              <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground text-xs">
                Concluída
              </span>
            ) : null}
          </div>
          <ProgressBar
            value={
              progress.totalLessons === 0
                ? 0
                : progress.completedLessons / progress.totalLessons
            }
            label={`Progresso da fase ${number}`}
            className="max-w-md"
          />
          <p className="text-muted-foreground text-xs tabular-nums">
            {progress.completedLessons} de {progress.totalLessons} aulas ·{" "}
            {formatStudyTime(progress.completedMinutes)} de{" "}
            {formatStudyTime(progress.totalMinutes)}
          </p>
        </div>

        <ChevronDownIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground transition-transform group-open/phase:rotate-180"
        />
      </summary>

      <div className="flex flex-col gap-6 border-t px-4 pt-4 pb-2">
        {phase.modules.map((module) => (
          <ModuleBlock
            key={module.id}
            module={module}
            completion={completion}
          />
        ))}
      </div>
    </details>
  );
}

function ModuleBlock({
  module,
  completion,
}: {
  module: IJourneyModule;
  completion: ILessonCompletion | undefined;
}) {
  const progress = moduleProgress(module);
  const groups = groupLessons(module.lessons);

  return (
    // Off-screen Modules skip layout and paint. `auto` in the intrinsic size
    // keeps the height once a Module was rendered.
    <section
      className={cn(
        "flex flex-col gap-1",
        module.collapsed
          ? null
          : "[contain-intrinsic-size:auto_24rem] [content-visibility:auto]",
      )}
    >
      <p className="text-accent-foreground text-xs">{module.courseTitle}</p>
      <h4 className="font-semibold">{module.title}</h4>
      <p className="text-muted-foreground text-xs tabular-nums">
        {progress.completedLessons} de {progress.totalLessons} aulas ·{" "}
        {formatStudyTime(progress.totalMinutes)}
      </p>
      {module.collapsed ? (
        <Link
          href={module.collapsed.href}
          className="mt-1 w-fit font-medium text-accent-foreground text-sm underline underline-offset-4 outline-none transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          Ver as aulas do módulo
        </Link>
      ) : null}
      {groups.map((group) => (
        <div key={group.key} className="mt-2">
          {group.label ? (
            <p className="mt-1 font-medium text-muted-foreground text-xs uppercase tracking-wider">
              {group.label}
            </p>
          ) : null}
          <ul className="divide-y">
            {group.lessons.map((lesson) => (
              <LessonRow
                key={lesson.id}
                lesson={lesson}
                completion={completion}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

type TLessonRun = {
  key: string;
  label: string | null;
  lessons: IJourneyLesson[];
};

/** Splits a Module's Lessons into runs that share a Lesson Group label. */
function groupLessons(lessons: IJourneyLesson[]): TLessonRun[] {
  const runs: TLessonRun[] = [];
  for (const lesson of lessons) {
    const last = runs.at(-1);
    if (last && last.label === lesson.group) {
      last.lessons.push(lesson);
      continue;
    }
    runs.push({ key: lesson.id, label: lesson.group, lessons: [lesson] });
  }
  return runs;
}
