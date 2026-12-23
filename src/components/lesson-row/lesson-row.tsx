import { cn } from "cn";
import { CircleCheckIcon, CircleIcon, ExternalLinkIcon } from "lucide-react";
import { ArchivedLessonBadge } from "@/components/archived-lesson-badge/archived-lesson-badge";
import { CompleteLessonDialog } from "@/components/complete-lesson-dialog/complete-lesson-dialog";
import type {
  IJourneyLesson,
  ILessonCompletion,
} from "@/components/phase-list/journey.types";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatShortDay } from "@/lib/calendar-day";
import { formatStudyTime } from "@/lib/format-study-time";
import { isHttpsUrl } from "@/lib/is-https-url";
import { LESSON_TYPE_LABEL } from "@/lib/lesson-type-label";

export interface ILessonRowProps {
  lesson: IJourneyLesson;
  /** Lets the Learner complete the Lesson. Without it the control is inert. */
  completion?: ILessonCompletion;
}

/**
 * The completion control and the link to the original platform are separate
 * targets, so opening a Lesson never completes it by accident.
 */
export function LessonRow({ lesson, completion }: ILessonRowProps) {
  const isCompleted = lesson.completedOn !== null;
  const duration =
    lesson.type === "video" && lesson.durationMinutes !== null
      ? formatStudyTime(lesson.durationMinutes)
      : null;

  return (
    <li className="flex items-center gap-3 py-2">
      {isCompleted ? (
        <span className="flex size-11 shrink-0 items-center justify-center text-accent-foreground">
          <CircleCheckIcon aria-hidden="true" className="size-6" />
        </span>
      ) : lesson.xp === null ? null : completion ? (
        <CompleteLessonDialog
          lesson={{ id: lesson.id, title: lesson.title, xp: lesson.xp }}
          completion={completion}
        />
      ) : (
        <button
          type="button"
          aria-label={`Concluir ${lesson.title}`}
          className="group/complete flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <CircleIcon aria-hidden="true" className="size-6" />
        </button>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p
          className={cn(
            "flex flex-wrap items-center gap-x-2 gap-y-1 text-sm",
            isCompleted ? "text-muted-foreground" : "font-medium",
          )}
        >
          <span>{lesson.title}</span>
          {lesson.archived ? <ArchivedLessonBadge /> : null}
        </p>
        <p className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
          <span>{LESSON_TYPE_LABEL[lesson.type]}</span>
          {duration ? <Dot /> : null}
          {duration ? <span>{duration}</span> : null}
          {lesson.xp === null ? null : <Dot />}
          {lesson.xp === null ? null : (
            <XpAmount value={lesson.xp} className="font-medium" />
          )}
          {lesson.completedOn ? <Dot /> : null}
          {lesson.completedOn ? (
            <span>Concluída em {formatShortDay(lesson.completedOn)}</span>
          ) : null}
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

function Dot() {
  return <span aria-hidden="true">·</span>;
}
