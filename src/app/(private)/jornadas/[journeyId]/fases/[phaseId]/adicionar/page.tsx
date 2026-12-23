import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/app/(private)/catalogo/_components/back-link";
import { LOADING_NOTICE } from "@/app/(private)/catalogo/_components/loading-notice";
import { isCatalogId } from "@/server/application/catalog-ids";
import { requireSignedIn } from "@/server/auth/session";
import { NoticeBanner } from "../../../../_components/notice-banner";
import { describeNotice, NOTICE_PARAM } from "../../../../_components/notices";
import { ModulePicker } from "./_components/module-picker";

export const metadata: Metadata = { title: "Adicionar módulo · Xtudy" };

type TPickerProps =
  PageProps<"/jornadas/[journeyId]/fases/[phaseId]/adicionar">;

export default function AddModulePage({ params, searchParams }: TPickerProps) {
  return (
    <Suspense fallback={LOADING_NOTICE}>
      <AddModule params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function AddModule({
  params,
  searchParams,
}: Pick<TPickerProps, "params" | "searchParams">) {
  const [{ journeyId, phaseId }, query, { learner, application }] =
    await Promise.all([params, searchParams, requireSignedIn()]);
  const now = new Date();
  const [journey, catalog] = await Promise.all([
    application.readJourney(learner, now, { journeyId }),
    application.readCatalog(learner, now),
  ]);
  const phase = journey?.phases.find((item) => item.id === phaseId);
  if (!journey || !phase) notFound();

  const asked = first(query.curso);
  const courseId =
    asked && isCatalogId(asked) && catalog.some((item) => item.id === asked)
      ? asked
      : catalog[0]?.id;
  const course = courseId
    ? await application.readCourse(learner, now, { courseId })
    : null;

  return (
    <>
      <BackLink href={`/jornadas/${journey.id}`} label={journey.title} />
      <NoticeBanner
        notice={describeNotice(first(query[NOTICE_PARAM]), {
          journeyTitle: journey.title,
        })}
      />
      <ModulePicker
        journey={journey}
        phase={phase}
        catalog={catalog}
        course={course}
      />
    </>
  );
}
