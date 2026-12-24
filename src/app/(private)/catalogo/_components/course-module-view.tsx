import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
} from "lucide-react";
import Link from "next/link";

import { ArchivedLessonBadge } from "@/components/archived-lesson-badge/archived-lesson-badge";
import { formatDurationSeconds } from "@/lib/format-duration-seconds";
import { isHttpsUrl } from "@/lib/is-https-url";
import { LESSON_TYPE_LABEL } from "@/lib/lesson-type-label";
import type {
  CourseLesson,
  CourseModuleDetail,
} from "@/server/application/read-course-module";

export interface ICourseModuleViewProps {
  module: CourseModuleDetail;
}

/** A Module's Lessons in order, under their Lesson Group labels. */
export function CourseModuleView({ module }: ICourseModuleViewProps) {
  const base = `/catalogo/cursos/${module.course.id}/modulos`;

  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">
          {module.sectionTitle ? `${module.sectionTitle} · ` : null}
          Módulo {module.number} de {module.totalModules}
        </p>
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          {module.title}
        </h1>
      </header>

      <div className="flex flex-col gap-4 rounded-xl border bg-card p-3 sm:p-5">
        {module.lessonGroups.map((group, index) => (
          <section
            // biome-ignore lint/suspicious/noArrayIndexKey: groups never reorder and labels may repeat
            key={index}
            aria-label={group.label ?? undefined}
            className="flex flex-col"
          >
            {group.label ? (
              <h2 className="px-2 pt-2 pb-1 font-medium text-muted-foreground text-xs uppercase tracking-wider">
                {group.label}
              </h2>
            ) : null}
            <ol className="flex flex-col">
              {group.lessons.map((lesson) => (
                <LessonItem key={lesson.id} lesson={lesson} />
              ))}
            </ol>
          </section>
        ))}
      </div>

      <nav
        aria-label="Módulos"
        className="flex flex-wrap justify-between gap-2"
      >
        {module.previous ? (
          <Link
            href={`${base}/${module.previous.id}`}
            className="flex min-h-11 max-w-[48%] items-center gap-1.5 rounded-lg px-3 text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronLeftIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{module.previous.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {module.next ? (
          <Link
            href={`${base}/${module.next.id}`}
            className="flex min-h-11 max-w-[48%] items-center gap-1.5 rounded-lg px-3 text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="truncate">{module.next.title}</span>
            <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        ) : null}
      </nav>
    </>
  );
}

function LessonItem({ lesson }: { lesson: CourseLesson }) {
  return (
    <li className="flex items-center gap-3 rounded-lg px-2 py-1.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-sm">
          <span>{lesson.title}</span>
          {lesson.archived ? <ArchivedLessonBadge /> : null}
        </p>
        <p className="text-muted-foreground text-xs">
          {LESSON_TYPE_LABEL[lesson.type]}
          {lesson.type === "video"
            ? lesson.durationSeconds === null
              ? " · sem duração"
              : ` · ${formatDurationSeconds(lesson.durationSeconds)}`
            : null}
        </p>
      </div>
      {!lesson.archived && isHttpsUrl(lesson.url) ? (
        <a
          href={lesson.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir ${lesson.title} na plataforma original`}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ExternalLinkIcon aria-hidden="true" className="size-4" />
        </a>
      ) : null}
    </li>
  );
}
