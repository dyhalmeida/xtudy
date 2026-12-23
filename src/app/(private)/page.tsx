import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { modulesProgress } from "@/components/phase-list/lesson-progress";
import { PhaseList } from "@/components/phase-list/phase-list";
import { buttonVariants } from "@/components/ui/button";
import { formatCount } from "@/lib/format-count";
import { formatStudyTime } from "@/lib/format-study-time";
import type { ActiveJourney } from "@/server/application/read-active-journey";
import { signOut } from "@/server/auth/actions";
import { requireSignedIn } from "@/server/auth/session";

import { toJourneyPhases } from "./_components/journey-phases";

export const metadata: Metadata = { title: "Jornada · Xtudy" };

export default function Home() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Carregando…</p>}>
      <LearnerHome />
    </Suspense>
  );
}

async function LearnerHome() {
  const { learner, application } = await requireSignedIn();
  const now = new Date();
  const [profile, journey] = await Promise.all([
    application.readProfile(learner, now),
    application.readActiveJourney(learner, now),
  ]);

  return (
    <>
      <div className="flex items-center justify-between gap-3 text-sm">
        <p>Olá, {profile.name}!</p>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-md border px-3 py-1.5 font-medium"
          >
            Sair
          </button>
        </form>
      </div>

      <Link
        href="/jornadas"
        className="flex min-h-11 w-fit items-center text-accent-foreground text-sm hover:underline"
      >
        Gerenciar jornadas
      </Link>

      {journey ? <ActiveJourneyView journey={journey} /> : <NoJourney />}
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

function ActiveJourneyView({ journey }: { journey: ActiveJourney }) {
  const phases = toJourneyPhases(journey);
  const modules = phases.flatMap((phase) => phase.modules);
  const { totalLessons, totalMinutes } = modulesProgress(modules);

  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="font-medium text-accent-foreground text-sm">
          Jornada ativa
        </p>
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          {journey.title}
        </h1>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-10">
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
              {formatCount(totalLessons, "aula", "aulas")}
            </p>
            <p className="text-muted-foreground text-sm tabular-nums">
              {formatStudyTime(totalMinutes)} de vídeo com duração conhecida
            </p>
            <p className="mt-2 text-muted-foreground text-sm">
              Progresso, XP, nível e constância aparecem aqui quando você puder
              concluir aulas.
            </p>
          </section>
        </aside>

        <section aria-labelledby="phases-title" className="flex flex-col gap-3">
          <h2 id="phases-title" className="font-semibold text-lg">
            Fases
          </h2>
          <PhaseList phases={phases} />
        </section>
      </div>
    </>
  );
}
