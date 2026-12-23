import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import type { CatalogCourse } from "@/server/application/read-catalog";

import { describeTotals } from "./describe-totals";

export interface ICatalogCourseItemProps {
  course: CatalogCourse;
}

/** One Course of the Catalog, linking to its page. */
export function CatalogCourseItem({ course }: ICatalogCourseItemProps) {
  return (
    <Link
      href={`/catalogo/cursos/${course.id}`}
      className="group flex items-center gap-4 rounded-xl border bg-card p-5 outline-none transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="font-semibold text-lg leading-snug">{course.title}</h2>
        <p className="text-muted-foreground text-sm">{course.host}</p>
        <p className="text-sm tabular-nums">{describeTotals(course)}</p>
      </div>
      <ChevronRightIcon
        aria-hidden="true"
        className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}
