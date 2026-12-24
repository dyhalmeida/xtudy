import Link from "next/link";

import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/format-count";
import { formatDurationSeconds } from "@/lib/format-duration-seconds";
import type { JourneySummary } from "@/server/application/read-journeys";

import { activateJourney } from "../actions";

export interface IJourneyListProps {
  journeys: JourneySummary[];
}

/** The Learner's Journeys, each linking to its editor. */
export function JourneyList({ journeys }: IJourneyListProps) {
  return (
    <ul className="flex flex-col gap-3">
      {journeys.map((journey) => (
        <li
          key={journey.id}
          className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-5"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-semibold text-lg leading-snug">
                {journey.title}
              </h2>
              {journey.active ? (
                <span className="rounded-full bg-accent px-2 py-0.5 font-medium text-accent-foreground text-xs">
                  Jornada ativa
                </span>
              ) : null}
            </div>
            <p className="text-muted-foreground text-sm tabular-nums">
              {describeJourney(journey)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {journey.active ? null : (
              <form action={activateJourney}>
                <input type="hidden" name="journeyId" value={journey.id} />
                <input type="hidden" name="from" value="lista" />
                <Button
                  type="submit"
                  variant="outline"
                  size="lg"
                  className="h-11"
                  aria-label={`Ativar a jornada “${journey.title}”`}
                >
                  Ativar
                </Button>
              </form>
            )}
            <Link
              href={`/jornadas/${journey.id}`}
              aria-label={`Editar a jornada “${journey.title}”`}
              className="inline-flex h-11 items-center rounded-lg border px-4 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              Editar
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

function describeJourney(journey: JourneySummary): string {
  return [
    formatCount(journey.phases, "fase", "fases"),
    formatCount(journey.modules, "módulo", "módulos"),
    formatCount(journey.lessons, "aula", "aulas"),
    journey.videoDurationSeconds > 0
      ? formatDurationSeconds(journey.videoDurationSeconds)
      : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}
