"use client";

import { ChevronRightIcon } from "lucide-react";
import { consistencyWindow } from "@/components/consistency-panel/build-consistency-weeks";
import { ConsistencyPanel } from "@/components/consistency-panel/consistency-panel";
import type { IConsistencyDay } from "@/components/consistency-panel/consistency-panel.types";
import { describeDayValue } from "@/components/consistency-panel/describe-consistency-day";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatLongDay } from "@/lib/calendar-day";
import { formatStudyTime } from "@/lib/format-study-time";

export interface IConsistencyYearDialogProps {
  days: IConsistencyDay[];
  /** `YYYY-MM-DD` in the Learner's time zone. */
  today: string;
}

const YEAR_WEEKS = 53;

export function ConsistencyYearDialog({
  days,
  today,
}: IConsistencyYearDialogProps) {
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="link"
            className="h-auto px-0 text-accent-foreground"
          />
        }
      >
        Ver ano inteiro
        <ChevronRightIcon aria-hidden="true" />
      </DialogTrigger>
      <DialogContent className="dark flex max-h-[min(92svh,52rem)] flex-col gap-5 overflow-y-auto p-5 sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="text-lg">Constância no ano</DialogTitle>
          <DialogDescription>
            Cada quadrado é um dia. Passe o ponteiro ou use as setas para ver o
            tempo de estudo de cada um.
          </DialogDescription>
        </DialogHeader>

        <YearDetails days={days} today={today} />
      </DialogContent>
    </Dialog>
  );
}

/** Its own component so the year is only worked out once the dialog opens. */
function YearDetails({ days, today }: IConsistencyYearDialogProps) {
  const { firstDay, lastDay } = consistencyWindow(today, YEAR_WEEKS);
  const marked: IConsistencyDay[] = [];
  let studyDayCount = 0;
  let studyMinutes = 0;

  for (const day of days) {
    if (day.date < firstDay || day.date > lastDay) continue;
    if (!day.isStudyDay && !day.isRestDay) continue;

    marked.push(day);
    if (day.isStudyDay && day.date <= today) {
      studyDayCount += 1;
      studyMinutes += day.studyMinutes;
    }
  }
  marked.sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <div className="flex gap-1.5">
          <dt className="sr-only">Dias de estudo</dt>
          <dd className="font-semibold tabular-nums">
            {studyDayCount === 1
              ? "1 dia de estudo"
              : `${studyDayCount} dias de estudo`}
          </dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Tempo de estudo</dt>
          <dd className="font-semibold tabular-nums">
            {formatStudyTime(studyMinutes)}
          </dd>
        </div>
      </dl>

      <ConsistencyPanel
        days={days}
        today={today}
        weeks={YEAR_WEEKS}
        label="Constância no ano"
      />

      <details className="group/table">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium text-accent-foreground text-sm outline-none hover:underline focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          Ver como tabela
          <ChevronRightIcon
            aria-hidden="true"
            className="size-4 transition-transform group-open/table:rotate-90"
          />
        </summary>
        <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Dias com estudo ou descanso</caption>
            <thead className="sticky top-0 bg-popover text-muted-foreground text-xs">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Dia
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Tempo de estudo
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {marked.map((day) => (
                <tr key={day.date}>
                  <td className="px-3 py-2">{formatLongDay(day.date)}</td>
                  <td className="px-3 py-2 tabular-nums">
                    {describeDayValue({
                      ...day,
                      isToday: day.date === today,
                      isFuture: day.date > today,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-muted-foreground text-xs">
          Dias sem estudo e sem descanso ficam fora da tabela.
        </p>
      </details>
    </>
  );
}
