"use client";

import { Button } from "@/components/ui/button";

import type {
  IJourneyModule,
  ILessonCompletion,
  TLessonCompletionState,
} from "./journey.types";
import { ModuleBlock } from "./module-block";
import { usePhaseOpen } from "./phase-details";
import { usePhaseLessons } from "./use-phase-lessons";

export interface IPhaseLessonsOnDemandProps {
  /** Where the Phase's Modules, with their Lessons, load from. */
  url: string;
  /** The Phase's Modules as the page knows them: collapsed, with totals. */
  modules: IJourneyModule[];
  completion: ILessonCompletion | undefined;
}

/**
 * The content of a Phase whose Lessons are not on the page. They load when
 * the Learner first opens the Phase, then show and complete exactly like the
 * current Phase's. Until then the Modules show their totals.
 */
export function PhaseLessonsOnDemand({
  url,
  modules,
  completion,
}: IPhaseLessonsOnDemandProps) {
  const isOpen = usePhaseOpen();
  const { state, retry, markCompleted } = usePhaseLessons({
    url,
    isOpen,
    modules,
  });

  // A completed Lesson shows as such at once. The page refresh that follows
  // brings the XP, the Streak and the progress.
  const onDemandCompletion: ILessonCompletion | undefined = completion && {
    ...completion,
    action: async (
      previous: TLessonCompletionState,
      formData: FormData,
    ): Promise<TLessonCompletionState> => {
      const result = await completion.action(previous, formData);
      const lessonId = formData.get("lessonId");
      if (result.status === "completed" && typeof lessonId === "string") {
        markCompleted(lessonId, result.completedOn);
      }
      return result;
    },
  };

  if (state.status === "loaded") {
    return state.modules.map((module) => (
      <ModuleBlock
        key={module.id}
        module={module}
        completion={onDemandCompletion}
      />
    ));
  }

  return (
    <>
      {state.status === "loading" ? (
        <p role="status" className="text-muted-foreground text-sm">
          Carregando as aulas da fase…
        </p>
      ) : null}
      {state.status === "failed" ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm"
        >
          <p className="text-destructive">
            Não foi possível carregar as aulas desta fase.
          </p>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11"
            onClick={retry}
          >
            Tentar de novo
          </Button>
        </div>
      ) : null}
      {modules.map((module) => (
        <ModuleBlock key={module.id} module={module} completion={undefined} />
      ))}
    </>
  );
}
