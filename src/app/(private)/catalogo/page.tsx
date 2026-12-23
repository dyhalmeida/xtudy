import { UploadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { requireSignedIn } from "@/server/auth/session";

import { NoticeBanner } from "../jornadas/_components/notice-banner";
import { firstParam, NOTICE_PARAM } from "../jornadas/_components/notices";
import { CatalogCourseItem } from "./_components/catalog-course-item";
import { describeCatalogNotice } from "./_components/catalog-notices";
import { LOADING_NOTICE } from "./_components/loading-notice";

export const metadata: Metadata = { title: "Catálogo · Xtudy" };

export default function CatalogPage({ searchParams }: PageProps<"/catalogo">) {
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
        <CatalogNotice searchParams={searchParams} />
        <CatalogCourses />
        <ArchivedCourses />
      </Suspense>
    </>
  );
}

async function CatalogNotice({
  searchParams,
}: Pick<PageProps<"/catalogo">, "searchParams">) {
  const query = await searchParams;
  return (
    <NoticeBanner
      notice={describeCatalogNotice(firstParam(query[NOTICE_PARAM]))}
    />
  );
}

async function CatalogCourses() {
  const { learner, application } = await requireSignedIn();
  const courses = await application.readCatalog(learner, new Date());

  if (courses.length === 0) {
    const archived = await application.readArchivedCourses(learner, new Date());
    if (archived.length > 0) {
      return (
        <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
          Todos os seus cursos estão arquivados. Restaure um deles abaixo ou
          importe outro mapa.
        </p>
      );
    }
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

/** Archived Courses stay findable here, with a way back to the Catalog. */
async function ArchivedCourses() {
  const { learner, application } = await requireSignedIn();
  const archived = await application.readArchivedCourses(learner, new Date());
  if (archived.length === 0) return null;

  return (
    <details className="group/archived flex flex-col gap-4">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 font-semibold text-lg outline-none focus-visible:outline-2 focus-visible:outline-ring">
        Arquivados
        <span className="font-normal text-muted-foreground text-sm tabular-nums">
          ({archived.length})
        </span>
      </summary>
      <p className="text-muted-foreground text-sm">
        Cursos que você arquivou. Abra um para restaurá-lo ao catálogo.
      </p>
      <ul className="mt-3 grid items-start gap-4 md:grid-cols-2">
        {archived.map((course) => (
          <li key={course.id}>
            <CatalogCourseItem course={course} />
          </li>
        ))}
      </ul>
    </details>
  );
}
