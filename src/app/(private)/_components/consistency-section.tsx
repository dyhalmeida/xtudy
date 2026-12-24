import { type ReactNode, Suspense } from "react";

import { ConsistencyPanel } from "@/components/consistency-panel/consistency-panel";
import { ConsistencyYearDialog } from "@/components/consistency-year-dialog/consistency-year-dialog";
import { StreakSummary } from "@/components/streak-summary/streak-summary";
import { requireSignedIn } from "@/server/auth/session";

/** About four months: it fits the Journey's side panel. */
const RECENT_WEEKS = 18;

/**
 * The Consistency Panel and Streak of the signed-in Learner, for the Journey's
 * side panel. It reads its own data behind its own boundary, so the Phases do
 * not wait for it.
 */
export function ConsistencySection() {
  return (
    <Suspense
      fallback={
        <ConsistencyFrame>
          <p className="text-muted-foreground">Carregando…</p>
        </ConsistencyFrame>
      }
    >
      <LearnerConsistency />
    </Suspense>
  );
}

async function LearnerConsistency() {
  const { learner, application } = await requireSignedIn();
  const {
    today,
    days,
    currentStreak,
    bestStreak,
    restDaysInStock,
    restDayStockLimit,
  } = await application.readConsistency(learner, new Date());

  return (
    <ConsistencyFrame
      action={<ConsistencyYearDialog days={days} today={today} />}
    >
      <StreakSummary
        currentStreak={currentStreak}
        bestStreak={bestStreak}
        restDaysInStock={restDaysInStock}
        restDayStockLimit={restDayStockLimit}
      />
      <ConsistencyPanel days={days} today={today} weeks={RECENT_WEEKS} />
    </ConsistencyFrame>
  );
}

function ConsistencyFrame({
  action,
  children,
}: {
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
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
        {action}
      </div>
      {children}
    </section>
  );
}
