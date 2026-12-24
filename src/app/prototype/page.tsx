import type { Metadata } from "next";

import { CareerLevelCard } from "@/components/career-level-card/career-level-card";
import { ConsistencyPanel } from "@/components/consistency-panel/consistency-panel";
import { ConsistencyYearDialog } from "@/components/consistency-year-dialog/consistency-year-dialog";
import { JourneyProgress } from "@/components/journey-progress/journey-progress";
import { lessonProgress } from "@/components/phase-list/lesson-progress";
import { PhaseList } from "@/components/phase-list/phase-list";
import { StreakSummary } from "@/components/streak-summary/streak-summary";

import {
  ACTIVE_JOURNEY_TITLE,
  CAREER_LEVELS,
  CONSISTENCY_DAYS,
  JOURNEY_PHASES,
  REST_DAY_STOCK_LIMIT,
  REST_DAYS_IN_STOCK,
  STREAK,
  TODAY,
  TOTAL_XP,
} from "./_data/sample-data";

export const metadata: Metadata = { title: "Jornada" };

export default function JourneyPrototypePage() {
  const progress = lessonProgress(
    JOURNEY_PHASES.flatMap((phase) => phase.modules.flatMap((m) => m.lessons)),
  );
  const currentIndex = JOURNEY_PHASES.findIndex(
    (phase) => phase.status === "current",
  );

  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="font-medium text-accent-foreground text-sm">
          Jornada ativa
          {currentIndex === -1
            ? null
            : ` · Fase ${currentIndex + 1} de ${JOURNEY_PHASES.length}`}
        </p>
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          {ACTIVE_JOURNEY_TITLE}
        </h1>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-10">
          <div className="rounded-xl border bg-card p-5">
            <JourneyProgress {...progress} />
          </div>

          <div className="rounded-xl border bg-card p-5">
            <CareerLevelCard levels={CAREER_LEVELS} totalXp={TOTAL_XP} />
          </div>

          <section
            aria-labelledby="consistency-title"
            className="flex flex-col gap-4 rounded-xl border bg-card p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="consistency-title"
                className="font-medium text-muted-foreground text-xs uppercase tracking-wider"
              >
                Constância
              </h2>
              <ConsistencyYearDialog days={CONSISTENCY_DAYS} today={TODAY} />
            </div>
            <StreakSummary
              currentStreak={STREAK.current}
              bestStreak={STREAK.best}
              restDaysInStock={REST_DAYS_IN_STOCK}
              restDayStockLimit={REST_DAY_STOCK_LIMIT}
            />
            <ConsistencyPanel
              days={CONSISTENCY_DAYS}
              today={TODAY}
              weeks={18}
            />
          </section>
        </aside>

        <section aria-labelledby="phases-title" className="flex flex-col gap-3">
          <h2 id="phases-title" className="font-semibold text-lg">
            Fases
          </h2>
          <PhaseList phases={JOURNEY_PHASES} />
        </section>
      </div>
    </>
  );
}
