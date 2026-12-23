import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LOADING_NOTICE } from "@/app/(private)/catalogo/_components/loading-notice";
import { requireSignedIn } from "@/server/auth/session";
import { JourneyList } from "./_components/journey-list";
import { NoticeBanner } from "./_components/notice-banner";
import {
  describeNotice,
  NOTICE_JOURNEY_PARAM,
  NOTICE_PARAM,
} from "./_components/notices";
import { TitleForm } from "./_components/title-form";
import { createJourney } from "./actions";

export const metadata: Metadata = { title: "Jornadas · Xtudy" };

export default function JourneysPage({ searchParams }: PageProps<"/jornadas">) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          Jornadas
        </h1>
        <p className="text-muted-foreground">
          Monte jornadas com módulos de vários cursos e escolha qual delas você
          segue agora.
        </p>
      </header>

      <Suspense fallback={LOADING_NOTICE}>
        <Journeys searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function Journeys({
  searchParams,
}: Pick<PageProps<"/jornadas">, "searchParams">) {
  const [query, { learner, application }] = await Promise.all([
    searchParams,
    requireSignedIn(),
  ]);
  const journeys = await application.listJourneys(learner, new Date());
  const mentioned = journeys.find(
    (journey) => journey.id === first(query[NOTICE_JOURNEY_PARAM]),
  );
  const notice = describeNotice(first(query[NOTICE_PARAM]), {
    journeyTitle: mentioned?.title,
  });

  return (
    <>
      <NoticeBanner notice={notice} />

      {journeys.length > 0 ? (
        <JourneyList journeys={journeys} />
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
          Você ainda não tem jornadas. Crie uma vazia aqui ou abra um curso do{" "}
          <Link
            href="/catalogo"
            className="font-medium text-accent-foreground underline underline-offset-4"
          >
            catálogo
          </Link>{" "}
          para criar a jornada dele.
        </p>
      )}

      <section
        aria-labelledby="new-journey-title"
        className="flex flex-col gap-3 rounded-xl border bg-card p-5"
      >
        <h2 id="new-journey-title" className="font-semibold">
          Nova jornada vazia
        </h2>
        <p className="text-muted-foreground text-sm">
          Depois de criar, você adiciona as fases e os módulos. Para começar de
          um curso inteiro, abra o curso no catálogo e crie a jornada dele.
        </p>
        <TitleForm
          id="new-journey"
          action={createJourney}
          label="Nome da jornada"
          buttonLabel="Criar jornada"
          placeholder="Ex.: Rumo ao back-end"
        />
      </section>
    </>
  );
}
