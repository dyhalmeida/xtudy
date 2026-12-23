import { cn } from "cn";
import {
  ArchiveIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  CircleIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react";
import { ProgressBar } from "@/components/progress-bar/progress-bar";
import { Button } from "@/components/ui/button";
import { formatStudyTime } from "@/lib/format-study-time";
import { LESSON_TYPE_LABEL } from "@/lib/lesson-type-label";

import type { ICatalogCourse, ICatalogLesson } from "./catalog.types";

export interface ICourseCardProps {
  course: ICatalogCourse;
  className?: string;
}

export function CourseCard({ course, className }: ICourseCardProps) {
  const lessons = course.modules.flatMap((module) => module.lessons);
  const completed = lessons.filter((lesson) => lesson.isCompleted).length;
  const minutes = lessons.reduce(
    (sum, lesson) =>
      lesson.type === "video" ? sum + (lesson.durationMinutes ?? 0) : sum,
    0,
  );
  const modulesLabel =
    course.modules.length === 1
      ? "1 módulo"
      : `${course.modules.length} módulos`;
  const lessonsLabel =
    lessons.length === 1 ? "1 aula" : `${lessons.length} aulas`;

  return (
    <article
      className={cn(
        "flex flex-col gap-4 rounded-xl border bg-card p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-semibold text-lg leading-snug">{course.title}</h2>
          <p className="text-muted-foreground text-sm">{course.sourceHost}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {course.isInActiveJourney ? (
            <span className="rounded-full bg-accent px-2 py-0.5 font-medium text-accent-foreground text-xs">
              Na jornada ativa
            </span>
          ) : null}
          {course.isArchived ? (
            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground text-xs">
              Arquivado
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-sm tabular-nums">
          {modulesLabel} · {lessonsLabel} · {formatStudyTime(minutes)}
        </p>
        <ProgressBar
          value={lessons.length === 0 ? 0 : completed / lessons.length}
          label={`Aulas concluídas de ${course.title}`}
        />
        <p className="text-muted-foreground text-xs tabular-nums">
          {completed} de {lessons.length} aulas concluídas
        </p>
      </div>

      <details className="group/structure">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg font-medium text-accent-foreground text-sm outline-none focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          Ver estrutura
          <ChevronDownIcon
            aria-hidden="true"
            className="size-4 transition-transform group-open/structure:rotate-180"
          />
        </summary>
        <ol className="mt-2 flex flex-col gap-4">
          {course.modules.map((module) => (
            <li key={module.id} className="flex flex-col gap-1">
              <h3 className="font-semibold text-sm">{module.title}</h3>
              <ul className="flex flex-col">
                {module.lessons.map((lesson, index) => (
                  <CatalogLessonRow
                    key={lesson.id}
                    lesson={lesson}
                    opensGroup={
                      lesson.group !== null &&
                      module.lessons[index - 1]?.group !== lesson.group
                    }
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </details>

      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button variant="outline" size="lg" className="h-11">
          <RefreshCwIcon aria-hidden="true" />
          Reimportar
        </Button>
        {course.isArchived ? null : completed > 0 ? (
          <Button
            variant="ghost"
            size="lg"
            className="h-11"
            aria-label={`Arquivar ${course.title}`}
          >
            <ArchiveIcon aria-hidden="true" />
            Arquivar
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="lg"
            className="h-11"
            aria-label={`Excluir ${course.title}`}
          >
            <Trash2Icon aria-hidden="true" />
            Excluir
          </Button>
        )}
      </div>
    </article>
  );
}

function CatalogLessonRow({
  lesson,
  opensGroup,
}: {
  lesson: ICatalogLesson;
  opensGroup: boolean;
}) {
  return (
    <li className="flex flex-col">
      {opensGroup ? (
        <p className="mt-2 mb-1 font-medium text-muted-foreground text-xs uppercase tracking-wider">
          {lesson.group}
        </p>
      ) : null}
      <div className="flex items-center gap-2 py-1 text-sm">
        {lesson.isCompleted ? (
          <>
            <CircleCheckIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-accent-foreground"
            />
            <span className="sr-only">Concluída:</span>
          </>
        ) : (
          <CircleIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
        )}
        <span className="min-w-0 flex-1">{lesson.title}</span>
        {lesson.isArchived ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground text-xs">
            Aula arquivada
          </span>
        ) : null}
        <span className="shrink-0 text-muted-foreground text-xs">
          {LESSON_TYPE_LABEL[lesson.type]}
          {lesson.type === "video" && lesson.durationMinutes !== null
            ? ` · ${formatStudyTime(lesson.durationMinutes)}`
            : null}
        </span>
      </div>
    </li>
  );
}
