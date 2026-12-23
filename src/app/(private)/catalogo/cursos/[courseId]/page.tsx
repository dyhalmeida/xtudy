import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createJourneyFromCourse } from "@/app/(private)/jornadas/actions";
import { Button } from "@/components/ui/button";
import { requireSignedIn } from "@/server/auth/session";

import { BackLink } from "../../_components/back-link";
import { CourseOutlineView } from "../../_components/course-outline";
import { LOADING_NOTICE } from "../../_components/loading-notice";

export const metadata: Metadata = { title: "Curso · Xtudy" };

export default function CoursePage({
  params,
}: PageProps<"/catalogo/cursos/[courseId]">) {
  return (
    <>
      <BackLink href="/catalogo" label="Catálogo" />
      <Suspense fallback={LOADING_NOTICE}>
        <Course params={params} />
      </Suspense>
    </>
  );
}

async function Course({
  params,
}: Pick<PageProps<"/catalogo/cursos/[courseId]">, "params">) {
  const [{ courseId }, { learner, application }] = await Promise.all([
    params,
    requireSignedIn(),
  ]);
  const course = await application.readCourse(learner, new Date(), {
    courseId,
  });
  if (!course) notFound();

  return (
    <>
      <CourseOutlineView course={course} />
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
    </>
  );
}
