import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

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

  return <CourseOutlineView course={course} />;
}
