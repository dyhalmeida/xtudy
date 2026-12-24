import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/format-count";
import type { JourneyDetail } from "@/server/application/read-journeys";
import { ConfirmDelete } from "../../_components/confirm-delete";
import { TitleForm } from "../../_components/title-form";
import {
  activateJourney,
  createPhase,
  deleteJourney,
  renameJourney,
} from "../../actions";
import { PhaseCard } from "./phase-card";

export interface IJourneyEditorProps {
  journey: JourneyDetail;
}

/** A Journey with everything the Learner can change in it. */
export function JourneyEditor({ journey }: IJourneyEditorProps) {
  const { phases } = journey;

  return (
    <>
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-medium text-accent-foreground text-sm">
            {journey.active ? "Jornada ativa" : "Jornada"}
          </p>
          <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
            {journey.title}
          </h1>
        </div>

        <TitleForm
          id="journey-title"
          action={renameJourney}
          fields={{ journeyId: journey.id }}
          label="Nome da jornada"
          buttonLabel="Salvar nome"
          defaultValue={journey.title}
        />

        {journey.active ? null : (
          <form action={activateJourney} className="flex flex-col gap-2">
            <input type="hidden" name="journeyId" value={journey.id} />
            <p className="text-muted-foreground text-sm">
              Esta não é a sua jornada ativa. Ao ativá-la, ela passa a ser a que
              aparece na tela inicial.
            </p>
            <Button type="submit" size="lg" className="h-11 w-fit">
              Ativar esta jornada
            </Button>
          </form>
        )}
      </header>

      <section aria-labelledby="phases-title" className="flex flex-col gap-3">
        <h2 id="phases-title" className="font-semibold text-lg">
          Fases{" "}
          <span className="font-normal text-muted-foreground text-sm">
            ({formatCount(phases.length, "fase", "fases")})
          </span>
        </h2>

        {phases.length > 0 ? (
          <ol className="flex flex-col gap-3">
            {phases.map((phase, index) => (
              <li key={phase.id}>
                <PhaseCard
                  journeyId={journey.id}
                  phase={phase}
                  index={index}
                  count={phases.length}
                  otherPhases={phases.flatMap((other) =>
                    other.id === phase.id
                      ? []
                      : [{ id: other.id, title: other.title }],
                  )}
                />
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
            Esta jornada ainda não tem fases. Crie a primeira abaixo.
          </p>
        )}

        <div className="rounded-xl border bg-card p-5">
          <TitleForm
            id="new-phase"
            action={createPhase}
            fields={{ journeyId: journey.id }}
            label="Nome da nova fase"
            buttonLabel="Criar fase"
            placeholder="Ex.: Fundamentos"
          />
        </div>
      </section>

      <ConfirmDelete
        action={deleteJourney}
        fields={{ journeyId: journey.id }}
        summary="Excluir esta jornada"
        confirmLabel="Confirmar: excluir a jornada"
      >
        <p>
          A jornada “{journey.title}” e as suas fases serão excluídas. O
          catálogo, as aulas concluídas e o XP não mudam.
        </p>
        {journey.active ? (
          <p className="mt-2">
            Ela é a sua jornada ativa: se você tiver outras, a alterada mais
            recentemente passa a ser a ativa.
          </p>
        ) : null}
      </ConfirmDelete>
    </>
  );
}
