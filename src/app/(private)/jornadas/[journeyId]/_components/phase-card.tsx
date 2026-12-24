import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { ReorderButtons } from "@/components/reorder-buttons/reorder-buttons";
import { formatCount } from "@/lib/format-count";
import type { JourneyDetailPhase } from "@/server/application/read-journeys";
import { ConfirmDelete } from "../../_components/confirm-delete";
import { TitleForm } from "../../_components/title-form";
import { deletePhase, movePhase, renamePhase } from "../../actions";
import { ModuleRow } from "./module-row";

export interface IPhaseCardProps {
  journeyId: string;
  phase: JourneyDetailPhase;
  /** Place of the Phase in the Journey, from 0. */
  index: number;
  /** How many Phases the Journey has. */
  count: number;
  otherPhases: { id: string; title: string }[];
}

/** One Phase of a Journey: its place, name and Modules. */
export function PhaseCard({
  journeyId,
  phase,
  index,
  count,
  otherPhases,
}: IPhaseCardProps) {
  return (
    <section
      aria-labelledby={`phase-${phase.id}`}
      className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5"
    >
      <header className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted font-semibold text-muted-foreground tabular-nums"
        >
          {index + 1}
        </span>
        <div className="flex min-w-40 flex-1 flex-col">
          <h3 id={`phase-${phase.id}`} className="font-semibold">
            <span className="text-muted-foreground">Fase {index + 1} · </span>
            {phase.title}
          </h3>
          <p className="text-muted-foreground text-xs">
            {formatCount(phase.modules.length, "módulo", "módulos")}
          </p>
        </div>
        <ReorderButtons
          action={movePhase}
          fields={{ journeyId, phaseId: phase.id }}
          itemName={`Fase ${index + 1}, ${phase.title}`}
          upTo={index > 0 ? index - 1 : null}
          downTo={index < count - 1 ? index + 1 : null}
        />
      </header>

      {phase.modules.length > 0 ? (
        <ol className="flex flex-col gap-2">
          {phase.modules.map((module, position) => (
            <ModuleRow
              key={module.id}
              journeyId={journeyId}
              phaseId={phase.id}
              module={module}
              index={position}
              count={phase.modules.length}
              otherPhases={otherPhases}
            />
          ))}
        </ol>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-center text-muted-foreground text-sm">
          Esta fase ainda não tem módulos.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/jornadas/${journeyId}/fases/${phase.id}/adicionar`}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border px-4 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <PlusIcon aria-hidden="true" className="size-4" />
          Adicionar módulo
          <span className="sr-only"> à fase “{phase.title}”</span>
        </Link>
      </div>

      <details className="rounded-lg">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center rounded-lg px-3 font-medium text-sm outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          Renomear fase
          <span className="sr-only"> “{phase.title}”</span>
        </summary>
        <div className="mt-2">
          <TitleForm
            id={`rename-phase-${phase.id}`}
            action={renamePhase}
            fields={{ journeyId, phaseId: phase.id }}
            label="Novo nome da fase"
            buttonLabel="Salvar nome da fase"
            defaultValue={phase.title}
          />
        </div>
      </details>

      <ConfirmDelete
        action={deletePhase}
        fields={{ journeyId, phaseId: phase.id }}
        summary={`Excluir fase “${phase.title}”`}
        confirmLabel={`Confirmar: excluir a fase “${phase.title}”`}
      >
        <p>
          A fase sai desta jornada com{" "}
          {formatCount(phase.modules.length, "módulo", "módulos")}. Os módulos
          continuam no catálogo e em outras jornadas.
        </p>
      </ConfirmDelete>
    </section>
  );
}
