import { TrashIcon } from "lucide-react";
import Link from "next/link";
import { describeTotals } from "@/app/(private)/catalogo/_components/describe-totals";
import { ReorderButtons } from "@/components/reorder-buttons/reorder-buttons";
import { Button } from "@/components/ui/button";
import type { JourneyDetailModule } from "@/server/application/read-journeys";
import { moveModule, removeModule } from "../../actions";

export interface IModuleRowProps {
  journeyId: string;
  phaseId: string;
  module: JourneyDetailModule;
  /** Place of the Module in its Phase, from 0. */
  index: number;
  /** How many Modules the Phase has. */
  count: number;
  /** The other Phases of the Journey, where the Module could go instead. */
  otherPhases: { id: string; title: string }[];
}

/** One Module of a Phase, with what the Learner can do to its place. */
export function ModuleRow({
  journeyId,
  phaseId,
  module,
  index,
  count,
  otherPhases,
}: IModuleRowProps) {
  const selectId = `move-${module.id}`;

  return (
    <li
      id={`modulo-${module.id}`}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border bg-background p-3 [contain-intrinsic-size:auto_5rem] [content-visibility:auto]"
    >
      <div className="flex min-w-48 flex-1 flex-col gap-0.5">
        <Link
          href={`/catalogo/cursos/${module.courseId}/modulos/${module.id}`}
          className="w-fit font-medium text-sm outline-none hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {module.title}
        </Link>
        <p className="text-muted-foreground text-xs">{module.courseTitle}</p>
        <p className="text-muted-foreground text-xs tabular-nums">
          {describeTotals({
            lessons: module.lessonCount,
            videoDurationSeconds: module.videoDurationSeconds,
          })}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ReorderButtons
          action={moveModule}
          fields={{ journeyId, moduleId: module.id, toPhaseId: phaseId }}
          itemName={module.title}
          upTo={index > 0 ? index - 1 : null}
          downTo={index < count - 1 ? index + 1 : null}
        />

        {otherPhases.length > 0 ? (
          <form action={moveModule} className="flex items-center gap-1">
            <input type="hidden" name="journeyId" value={journeyId} />
            <input type="hidden" name="moduleId" value={module.id} />
            <input type="hidden" name="toIndex" value="end" />
            <label htmlFor={selectId} className="sr-only">
              Mover “{module.title}” para outra fase
            </label>
            <select
              id={selectId}
              name="toPhaseId"
              defaultValue={otherPhases[0]?.id}
              className="h-11 max-w-44 cursor-pointer rounded-lg border border-input bg-background px-2 text-sm transition-colors hover:bg-muted"
            >
              {otherPhases.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.title}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              variant="outline"
              className="h-11 px-3"
              aria-label={`Mover “${module.title}” para a fase escolhida`}
            >
              Mover
            </Button>
          </form>
        ) : null}

        <form action={removeModule}>
          <input type="hidden" name="journeyId" value={journeyId} />
          <input type="hidden" name="moduleId" value={module.id} />
          <Button
            type="submit"
            variant="ghost"
            className="size-11 text-destructive hover:text-destructive"
            aria-label={`Remover “${module.title}” da jornada`}
          >
            <TrashIcon aria-hidden="true" className="size-5" />
          </Button>
        </form>
      </div>
    </li>
  );
}
