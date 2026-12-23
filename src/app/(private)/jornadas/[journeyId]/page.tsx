import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/app/(private)/catalogo/_components/back-link";
import { LOADING_NOTICE } from "@/app/(private)/catalogo/_components/loading-notice";
import { requireSignedIn } from "@/server/auth/session";
import { NoticeBanner } from "../_components/notice-banner";
import { describeNotice, NOTICE_PARAM } from "../_components/notices";
import { JourneyEditor } from "./_components/journey-editor";

export const metadata: Metadata = { title: "Editar jornada · Xtudy" };

type TJourneyPageProps = PageProps<"/jornadas/[journeyId]">;

export default function JourneyPage({
  params,
  searchParams,
}: TJourneyPageProps) {
  return (
    <>
      <BackLink href="/jornadas" label="Jornadas" />
      <Suspense fallback={LOADING_NOTICE}>
        <Journey params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Journey({
  params,
  searchParams,
}: Pick<TJourneyPageProps, "params" | "searchParams">) {
  const [{ journeyId }, query, { learner, application }] = await Promise.all([
    params,
    searchParams,
    requireSignedIn(),
  ]);
  const journey = await application.readJourney(learner, new Date(), {
    journeyId,
  });
  if (!journey) notFound();

  const code = query[NOTICE_PARAM];
  const notice = describeNotice(Array.isArray(code) ? code[0] : code, {
    journeyTitle: journey.title,
  });

  return (
    <>
      <NoticeBanner notice={notice} />
      <JourneyEditor journey={journey} />
    </>
  );
}
