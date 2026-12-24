import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { describeTotals } from "@/app/(private)/catalogo/_components/describe-totals";
import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/format-count";
import type { CatalogCourse } from "@/server/application/read-catalog";
import type { CourseOutline } from "@/server/application/read-course";
import type { JourneyDetail } from "@/server/application/read-journeys";
import { addModule } from "../../../../../actions";

export interface IModulePickerProps {
  journey: JourneyDetail;
  phase: JourneyDetail["phases"][number];
  catalog: CatalogCourse[];
  /** The Course whose Modules are listed, or null when the Catalog is empty. */
  course: CourseOutline | null;
}

/**
 * Whole Modules of one Course at a time, to add to a Phase. A Module already
 * in the Journey says where, because it can appear only once.
 */
export function ModulePicker({
  journey,
  phase,
  catalog,
  course,
}: IModulePickerProps) {
  const phaseOf = new Map(
    journey.phases.flatMap((item) =>
      item.modules.map((module) => [module.id, item.title] as const),
    ),
  );

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          Adicionar módulo
        </h1>
        <p className="text-muted-foreground">
          À fase “{phase.title}” da jornada “{journey.title}”. Módulos inteiros,
          de qualquer curso do seu catálogo.
        </p>
      </header>

      {course ? (
        <>
          <nav aria-label="Cursos do catálogo">
            <ul className="flex flex-wrap gap-2">
              {catalog.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/jornadas/${journey.id}/fases/${phase.id}/adicionar?curso=${item.id}`}
                    aria-current={item.id === course.id ? "page" : undefined}
                    className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:bg-accent aria-[current=page]:font-medium"
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <section
            aria-labelledby="picker-course-title"
            className="flex flex-col gap-3"
          >
            <h2 id="picker-course-title" className="font-semibold text-lg">
              {course.title}{" "}
              <span className="font-normal text-muted-foreground text-sm">
                ({formatCount(course.modules, "módulo", "módulos")})
              </span>
            </h2>
            {course.sections.map((section) => (
              <div
                key={section.id ?? "modules"}
                className="flex flex-col gap-2 rounded-xl border bg-card p-3"
              >
                {section.title ? (
                  <h3 className="px-2 pt-1 font-medium text-muted-foreground text-sm">
                    {section.title}
                  </h3>
                ) : null}
                <ul className="flex flex-col gap-2">
                  {section.modules.map((module) => {
                    const where = phaseOf.get(module.id);
                    return (
                      <li
                        key={module.id}
                        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-background p-3 [contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]"
                      >
                        <div className="flex min-w-48 flex-1 flex-col gap-0.5">
                          <p className="font-medium text-sm">{module.title}</p>
                          <p className="text-muted-foreground text-xs tabular-nums">
                            {describeTotals(module)}
                          </p>
                        </div>
                        {where === undefined ? (
                          <form action={addModule}>
                            <input
                              type="hidden"
                              name="journeyId"
                              value={journey.id}
                            />
                            <input
                              type="hidden"
                              name="phaseId"
                              value={phase.id}
                            />
                            <input
                              type="hidden"
                              name="courseId"
                              value={course.id}
                            />
                            <input
                              type="hidden"
                              name="moduleId"
                              value={module.id}
                            />
                            <Button
                              type="submit"
                              variant="outline"
                              className="h-11 gap-1.5 px-4"
                              aria-label={`Adicionar “${module.title}” à fase “${phase.title}”`}
                            >
                              <PlusIcon aria-hidden="true" />
                              Adicionar
                            </Button>
                          </form>
                        ) : (
                          <p className="text-muted-foreground text-sm">
                            {`Já está na fase “${where}”`}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        </>
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
          Seu catálogo está vazio. Importe o mapa de um curso para ter módulos
          para adicionar.{" "}
          <Link
            href="/catalogo/importar"
            className="font-medium text-accent-foreground underline underline-offset-4 outline-none transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            Importar mapa do curso
          </Link>
        </p>
      )}
    </>
  );
}
