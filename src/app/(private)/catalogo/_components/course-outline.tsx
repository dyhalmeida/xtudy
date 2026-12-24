import {
  ChevronDownIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
} from "lucide-react";
import Link from "next/link";

import { formatCount } from "@/lib/format-count";
import { isHttpsUrl } from "@/lib/is-https-url";
import type { CourseOutline } from "@/server/application/read-course";

import { describeTotals } from "./describe-totals";

export interface ICourseOutlineProps {
  course: CourseOutline;
}

/** Sections open by default only while the Course stays short. */
const OPEN_ALL_UP_TO_MODULES = 20;

/**
 * A Course by section and Module. Lessons are not listed here: each Module
 * links to its own page, which keeps a Course with thousands of Lessons light.
 */
export function CourseOutlineView({ course }: ICourseOutlineProps) {
  const openAll = course.modules <= OPEN_ALL_UP_TO_MODULES;

  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          {course.title}
        </h1>
        <p className="text-sm tabular-nums">{describeTotals(course)}</p>
        {isHttpsUrl(course.url) ? (
          <a
            href={course.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 w-fit items-center gap-1.5 text-accent-foreground text-sm outline-none hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            Abrir em {course.host}
            <ExternalLinkIcon aria-hidden="true" className="size-4" />
          </a>
        ) : null}
      </header>

      <div className="flex flex-col gap-3">
        {course.sections.map((section, index) => (
          <details
            key={section.id ?? "modules"}
            open={openAll || index === 0}
            className="group/section rounded-xl border bg-card"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 rounded-lg outline-none transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <h2 className="min-w-0 flex-1 font-semibold">
                {section.title ?? "Módulos"}
              </h2>
              <span className="text-muted-foreground text-xs tabular-nums">
                {formatCount(section.modules.length, "módulo", "módulos")}
              </span>
              <ChevronDownIcon
                aria-hidden="true"
                className="size-4 shrink-0 transition-transform group-open/section:rotate-180"
              />
            </summary>
            <ol className="flex flex-col border-t p-2">
              {section.modules.map((module) => (
                // Off-screen rows skip layout and paint: a Course can have
                // hundreds of Modules. The focus ring stays inside the row,
                // which content-visibility clips.
                <li
                  key={module.id}
                  className="[contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]"
                >
                  <Link
                    href={`/catalogo/cursos/${course.id}/modulos/${module.id}`}
                    className="group/module flex min-h-14 items-center gap-3 rounded-lg px-3 py-2 outline-none hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
                  >
                    <span className="w-8 shrink-0 text-muted-foreground text-sm tabular-nums">
                      {module.number}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-sm">
                        <span>{module.title}</span>
                        {module.archived ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 font-normal text-muted-foreground text-xs">
                            Módulo arquivado
                          </span>
                        ) : null}
                      </span>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {describeTotals(module)}
                      </span>
                    </span>
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </Link>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </>
  );
}
