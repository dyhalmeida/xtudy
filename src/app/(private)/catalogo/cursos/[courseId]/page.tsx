import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NoticeBanner } from "@/app/(private)/jornadas/_components/notice-banner";
import {
  firstParam,
  NOTICE_PARAM,
} from "@/app/(private)/jornadas/_components/notices";
import { createJourneyFromCourse } from "@/app/(private)/jornadas/actions";
import { CourseRemoval } from "@/components/course-removal/course-removal";
import { Button } from "@/components/ui/button";
import { requireSignedIn } from "@/server/auth/session";
import { BackLink } from "../../_components/back-link";
import { describeCatalogNotice } from "../../_components/catalog-notices";
import { CourseOutlineView } from "../../_components/course-outline";
import { LOADING_NOTICE } from "../../_components/loading-notice";
import { archiveCourse, deleteCourse, restoreCourse } from "../../actions";

export const metadata: Metadata = { title: "Curso · Xtudy" };

export default function CoursePage({
  params,
  searchParams,
}: PageProps<"/catalogo/cursos/[courseId]">) {
  return (
    <>
      <BackLink href="/catalogo" label="Catálogo" />
      <Suspense fallback={LOADING_NOTICE}>
        <Course params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Course({
  params,
  searchParams,
}: Pick<PageProps<"/catalogo/cursos/[courseId]">, "params" | "searchParams">) {
  const [{ courseId }, query, { learner, application }] = await Promise.all([
    params,
    searchParams,
    requireSignedIn(),
  ]);
  const course = await application.readCourse(learner, new Date(), {
    courseId,
  });
  if (!course) notFound();

  return (
    <>
      <NoticeBanner
        notice={describeCatalogNotice(firstParam(query[NOTICE_PARAM]))}
      />
      {course.archived ? (
        <p className="w-fit rounded-full bg-muted px-3 py-1 text-muted-foreground text-sm">
          Curso arquivado
        </p>
      ) : null}
      <CourseOutlineView course={course} />
      {course.archived ? null : (
        <form
          action={createJourneyFromCourse}
          className="flex flex-col gap-2 rounded-xl border bg-card p-5"
        >
          <input type="hidden" name="courseId" value={course.id} />
          <h2 className="font-semibold">Jornada com este curso</h2>
          <p className="text-muted-foreground text-sm">
            Cria uma jornada com uma fase por seção do curso, ou uma por módulo
            quando ele não tem seções. Depois você pode mudar tudo.
          </p>
          <Button type="submit" size="lg" className="h-11 w-fit">
            Criar jornada com este curso
          </Button>
        </form>
      )}
      <CourseRemoval
        course={course}
        archiveAction={archiveCourse}
        restoreAction={restoreCourse}
        deleteAction={deleteCourse}
      />
    </>
  );
}
