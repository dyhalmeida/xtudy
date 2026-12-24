import { UploadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import type {
  ArchivedCourse,
  CatalogCourse,
} from "@/server/application/read-catalog";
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

      <Suspense>
        <CatalogNotice searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={LOADING_NOTICE}>
        <CatalogContent />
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

/** Both lists load together, so the empty state needs no second round trip. */
async function CatalogContent() {
  const { learner, application } = await requireSignedIn();
  const now = new Date();
  const [courses, archived] = await Promise.all([
    application.readCatalog(learner, now),
    application.readArchivedCourses(learner, now),
  ]);

  return (
    <>
      <CatalogCourses courses={courses} hasArchived={archived.length > 0} />
      <ArchivedCourses archived={archived} />
    </>
  );
}

function CatalogCourses({
  courses,
  hasArchived,
}: {
  courses: CatalogCourse[];
  hasArchived: boolean;
}) {
  if (courses.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
        {hasArchived
          ? "Todos os seus cursos estão arquivados. Restaure um deles abaixo ou importe outro mapa."
          : "Seu catálogo está vazio. Importe o mapa de um curso para começar."}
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
function ArchivedCourses({ archived }: { archived: ArchivedCourse[] }) {
  if (archived.length === 0) return null;

  return (
    <details className="group/archived flex flex-col gap-4">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg font-semibold text-lg outline-none transition-colors hover:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">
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
