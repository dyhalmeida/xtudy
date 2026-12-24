"use client";

import { CircleIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";

import type {
  IJourneyLesson,
  ILessonCompletion,
  TLessonCompletionState,
} from "@/components/phase-list/journey.types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatShortDay } from "@/lib/calendar-day";

export interface ICompleteLessonDialogProps {
  lesson: Pick<IJourneyLesson, "id" | "title"> & { xp: number };
  completion: ILessonCompletion;
}

const INITIAL_STATE: TLessonCompletionState = { status: "idle" };

const PROBLEM: Partial<Record<TLessonCompletionState["status"], string>> = {
  day_not_allowed:
    "O dia mudou desde que a página abriu. Recarregue a página e escolha de novo.",
  lesson_not_found: "Esta aula não está mais no seu catálogo.",
  failed: "Não foi possível concluir a aula. Tente de novo.",
};

/**
 * The control that completes a Lesson. It asks first, and lets the Learner
 * choose today or yesterday, so a Lesson is never completed by a stray tap.
 * Once the action succeeds the page shows the Lesson as completed, which
 * replaces this control.
 */
export function CompleteLessonDialog({
  lesson,
  completion,
}: ICompleteLessonDialogProps) {
  return (
    <Dialog>
      <DialogTrigger
        aria-label={`Concluir ${lesson.title}`}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <CircleIcon aria-hidden="true" className="size-6" />
      </DialogTrigger>
      <DialogContent className="dark">
        {/* Mounted only while open, so a closed dialog forgets old errors. */}
        <CompleteLessonForm lesson={lesson} completion={completion} />
      </DialogContent>
    </Dialog>
  );
}

function CompleteLessonForm({
  lesson,
  completion,
}: ICompleteLessonDialogProps) {
  const [state, formAction, isPending] = useActionState(
    async (
      previous: TLessonCompletionState,
      formData: FormData,
    ): Promise<TLessonCompletionState> => {
      try {
        return await completion.action(previous, formData);
      } catch (error) {
        // A signed-out Learner is redirected to sign in: let Next.js do it.
        unstable_rethrow(error);
        return { status: "failed" };
      }
    },
    INITIAL_STATE,
  );
  const problem = PROBLEM[state.status];

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="lessonId" value={lesson.id} />
      <DialogHeader>
        <DialogTitle>Concluir aula</DialogTitle>
        <DialogDescription>
          {lesson.title} vale <XpAmount value={lesson.xp} />. Quando você
          terminou esta aula?
        </DialogDescription>
      </DialogHeader>

      {problem ? (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      ) : null}

      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>
          Cancelar
        </DialogClose>
        <Button
          type="submit"
          name="studyDay"
          value={completion.yesterday}
          variant="secondary"
          disabled={isPending}
        >
          Ontem, {formatShortDay(completion.yesterday)}
        </Button>
        <Button
          type="submit"
          name="studyDay"
          value={completion.today}
          disabled={isPending}
        >
          Hoje, {formatShortDay(completion.today)}
        </Button>
      </DialogFooter>
    </form>
  );
}
