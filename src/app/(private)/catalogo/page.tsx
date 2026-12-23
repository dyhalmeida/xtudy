import { UploadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { requireSignedIn } from "@/server/auth/session";

import { CatalogCourseItem } from "./_components/catalog-course-item";
import { LOADING_NOTICE } from "./_components/loading-notice";

export const metadata: Metadata = { title: "Catálogo · Xtudy" };

export default function CatalogPage() {
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
            Catálogo
          </h1>
          <p className="text-muted-foreground">
            Os cursos que você importou. Monte jornadas com os módulos deles.
          </p>
        </div>
        <Link
          href="/catalogo/importar"
          className={buttonVariants({ size: "lg", className: "h-11" })}
        >
          <UploadIcon aria-hidden="true" />
          Importar mapa do curso
        </Link>
      </header>

      <Suspense fallback={LOADING_NOTICE}>
        <CatalogCourses />
      </Suspense>
    </>
  );
}

async function CatalogCourses() {
  const { learner, application } = await requireSignedIn();
  const courses = await application.readCatalog(learner, new Date());

  if (courses.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
        Seu catálogo está vazio. Importe o mapa de um curso para começar.
      </p>
    );
  }

  return (
    <ul className="grid items-start gap-4 md:grid-cols-2">
      {courses.map((course) => (
        <li key={course.id}>
          <CatalogCourseItem course={course} />
        </li>
      ))}
    </ul>
  );
}
