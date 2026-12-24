import { cn } from "cn";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { ProgressBar } from "@/components/progress-bar/progress-bar";
import { formatStudyTime } from "@/lib/format-study-time";

import type { IJourneyPhase, ILessonCompletion } from "./journey.types";
import { modulesProgress } from "./lesson-progress";
import { ModuleBlock } from "./module-block";
import { PhaseDetails } from "./phase-details";
import { PhaseLessonsOnDemand } from "./phase-lessons-on-demand";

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
    <PhaseDetails
      open={isCurrent}
      label={`Fase ${number} · ${phase.title}`}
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
        {phase.lessonsUrl ? (
          <PhaseLessonsOnDemand
            url={phase.lessonsUrl}
            modules={phase.modules}
            completion={completion}
          />
        ) : (
          phase.modules.map((module) => (
            <ModuleBlock
              key={module.id}
              module={module}
              completion={completion}
            />
          ))
        )}
      </div>
    </PhaseDetails>
  );
}
