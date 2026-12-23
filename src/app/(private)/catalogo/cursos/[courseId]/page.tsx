import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { requireSignedIn } from "@/server/auth/session";

import { BackLink } from "../../_components/back-link";
import { CourseOutlineView } from "../../_components/course-outline";

export const metadata: Metadata = { title: "Curso · Xtudy" };

export default function CoursePage({
  params,
}: PageProps<"/catalogo/cursos/[courseId]">) {
  return (
    <>
      <BackLink href="/catalogo" label="Catálogo" />
      <Suspense fallback={<p className="text-muted-foreground">Carregando…</p>}>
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

  return <CourseOutlineView course={course} />;
}
