import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { requireSignedIn } from "@/server/auth/session";

import { BackLink } from "../../../../_components/back-link";
import { CourseModuleView } from "../../../../_components/course-module-view";
import { LOADING_NOTICE } from "../../../../_components/loading-notice";

export const metadata: Metadata = { title: "Módulo · Xtudy" };

type TModulePageProps =
  PageProps<"/catalogo/cursos/[courseId]/modulos/[moduleId]">;

export default function ModulePage({ params }: TModulePageProps) {
  return (
    <Suspense fallback={LOADING_NOTICE}>
      <CourseModule params={params} />
    </Suspense>
  );
}

async function CourseModule({ params }: Pick<TModulePageProps, "params">) {
  const [{ courseId, moduleId }, { learner, application }] = await Promise.all([
    params,
    requireSignedIn(),
  ]);
  const module = await application.readCourseModule(learner, new Date(), {
    courseId,
    moduleId,
  });
  if (!module) notFound();

  return (
    <>
      <BackLink
        href={`/catalogo/cursos/${module.course.id}`}
        label={module.course.title}
      />
      <CourseModuleView module={module} />
    </>
  );
}
