import { cn } from "cn";
import { CircleCheckIcon, CircleIcon, ExternalLinkIcon } from "lucide-react";
import type {
  IJourneyLesson,
  TLessonType,
} from "@/components/phase-list/journey.types";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatShortDay } from "@/lib/calendar-day";
import { formatStudyTime } from "@/lib/format-study-time";
import { isHttpsUrl } from "@/lib/is-https-url";

export interface ILessonRowProps {
  lesson: IJourneyLesson;
}

const TYPE_LABEL: Record<TLessonType, string> = {
  video: "Vídeo",
  text: "Texto",
  link: "Link",
  quiz: "Questionário",
};

/**
 * The completion control and the link to the original platform are separate
 * targets, so opening a Lesson never completes it by accident.
 */
export function LessonRow({ lesson }: ILessonRowProps) {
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
            "text-sm",
            isCompleted ? "text-muted-foreground" : "font-medium",
          )}
        >
          {lesson.title}
        </p>
        <p className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
          <span>{TYPE_LABEL[lesson.type]}</span>
          {duration ? <Dot /> : null}
          {duration ? <span>{duration}</span> : null}
          <Dot />
          <XpAmount value={lesson.xp} className="font-medium" />
          {lesson.completedOn ? <Dot /> : null}
          {lesson.completedOn ? (
            <span>Concluída em {formatShortDay(lesson.completedOn)}</span>
          ) : null}
        </p>
      </div>

      {isHttpsUrl(lesson.url) ? (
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
