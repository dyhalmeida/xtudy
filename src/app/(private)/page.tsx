import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CareerLevelCard } from "@/components/career-level-card/career-level-card";
import { JourneyProgress } from "@/components/journey-progress/journey-progress";
import { modulesProgress } from "@/components/phase-list/lesson-progress";
import { PhaseList } from "@/components/phase-list/phase-list";
import { buttonVariants } from "@/components/ui/button";
import { addDays } from "@/lib/calendar-day";
import { CAREER_LEVELS } from "@/lib/career-levels";
import { formatCount } from "@/lib/format-count";
import type { ActiveJourney } from "@/server/application/read-active-journey";
import { signOut } from "@/server/auth/actions";
import { requireSignedIn } from "@/server/auth/session";
import { ConsistencySection } from "./_components/consistency-section";
import { toJourneyPhases } from "./_components/journey-phases";
import {
  LEVEL_REACHED_PARAM,
  LevelReachedBanner,
} from "./_components/level-reached";
import { completeLessonFromJourney } from "./actions";
import { readLearnerXp } from "./learner-xp";

export const metadata: Metadata = { title: "Jornada · Xtudy" };

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Carregando…</p>}>
      <LearnerHome searchParams={searchParams} />
    </Suspense>
  );
}

async function LearnerHome({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  const [query, { learner, application }] = await Promise.all([
    searchParams,
    requireSignedIn(),
  ]);
  const now = new Date();
  const [profile, journey, xp] = await Promise.all([
    application.readProfile(learner, now),
    application.readActiveJourney(learner, now),
    readLearnerXp(),
  ]);

  return (
    <>
      <div className="flex items-center justify-between gap-3 text-sm">
        <p>Olá, {profile.name}!</p>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-md border px-3 py-1.5 font-medium outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            Sair
          </button>
        </form>
      </div>

      <LevelReachedBanner
        param={query[LEVEL_REACHED_PARAM]}
        totalXp={xp.totalXp}
      />

      <Link
        href="/jornadas"
        className="flex min-h-11 w-fit items-center text-accent-foreground text-sm outline-none hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        Gerenciar jornadas
      </Link>

      {journey ? (
        <ActiveJourneyView
          journey={journey}
          totalXp={xp.totalXp}
          today={profile.today}
        />
      ) : (
        <NoJourney />
      )}
    </>
  );
}

function NoJourney() {
  return (
    <section className="flex flex-col items-center gap-4 rounded-xl border border-dashed p-8 text-center">
      <h1 className="font-heading font-semibold text-2xl tracking-tight">
        Você ainda não tem uma jornada
      </h1>
      <p className="max-w-md text-muted-foreground">
        Importe o mapa de um curso no catálogo e crie a jornada dele, ou abra o
        catálogo para ver o que já está lá.
      </p>
      <Link
        href="/catalogo"
        className={buttonVariants({ size: "lg", className: "h-11" })}
      >
        Ir para o catálogo
      </Link>
    </section>
  );
}

function ActiveJourneyView({
  journey,
  totalXp,
  today,
}: {
  journey: ActiveJourney;
  totalXp: number;
  /** `YYYY-MM-DD` in São Paulo. */
  today: string;
}) {
  const phases = toJourneyPhases(journey);
  const modules = phases.flatMap((phase) => phase.modules);
  const progress = modulesProgress(modules);
  const currentIndex = phases.findIndex((phase) => phase.status === "current");

  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="font-medium text-accent-foreground text-sm">
          Jornada ativa
          {currentIndex === -1
            ? null
            : ` · Fase ${currentIndex + 1} de ${phases.length}`}
        </p>
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          {journey.title}
        </h1>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-10">
          <div className="rounded-xl border bg-card p-5">
            <JourneyProgress {...progress} />
          </div>

          <div className="rounded-xl border bg-card p-5">
            <CareerLevelCard levels={CAREER_LEVELS} totalXp={totalXp} />
          </div>

          <section
            aria-labelledby="journey-summary-title"
            className="flex flex-col gap-2 rounded-xl border bg-card p-5"
          >
            <h2
              id="journey-summary-title"
              className="font-medium text-muted-foreground text-xs uppercase tracking-wider"
            >
              Resumo da jornada
            </h2>
            <p className="font-semibold tabular-nums">
              {formatCount(phases.length, "fase", "fases")} ·{" "}
              {formatCount(modules.length, "módulo", "módulos")} ·{" "}
              {formatCount(progress.totalLessons, "aula", "aulas")}
            </p>
          </section>

          <ConsistencySection />
        </aside>

        <section aria-labelledby="phases-title" className="flex flex-col gap-3">
          <h2 id="phases-title" className="font-semibold text-lg">
            Fases
          </h2>
          <PhaseList
            phases={phases}
            completion={{
              today,
              yesterday: addDays(today, -1),
              action: completeLessonFromJourney,
            }}
          />
        </section>
      </div>
    </>
  );
}
