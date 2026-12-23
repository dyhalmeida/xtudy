import { UploadIcon } from "lucide-react";
import type { Metadata } from "next";

import { CourseCard } from "@/components/course-card/course-card";
import { Button } from "@/components/ui/button";

import { ARCHIVED_COURSES, CATALOG_COURSES } from "../_data/sample-data";

export const metadata: Metadata = { title: "Catálogo" };

export default function CatalogPrototypePage() {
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
        <Button size="lg" className="h-11">
          <UploadIcon aria-hidden="true" />
          Importar mapa do curso
        </Button>
      </header>

      <ul className="grid gap-4 md:grid-cols-2">
        {CATALOG_COURSES.map((course) => (
          <li key={course.id} className="flex">
            <CourseCard course={course} className="flex-1" />
          </li>
        ))}
      </ul>

      <section aria-labelledby="archived-title" className="flex flex-col gap-4">
        <h2 id="archived-title" className="font-semibold text-xl">
          Arquivados
        </h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {ARCHIVED_COURSES.map((course) => (
            <li key={course.id} className="flex">
              <CourseCard course={course} className="flex-1" />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
