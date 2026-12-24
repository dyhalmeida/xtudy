import { cn } from "cn";

import { formatStudyTime } from "@/lib/format-study-time";

export interface IJourneyProgressProps {
  completedLessons: number;
  totalLessons: number;
  completedMinutes: number;
  totalMinutes: number;
  className?: string;
}

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Journey progress counts completed Lessons. Hours come second. */
export function JourneyProgress({
  completedLessons,
  totalLessons,
  completedMinutes,
  totalMinutes,
  className,
}: IJourneyProgressProps) {
  const ratio = totalLessons === 0 ? 0 : completedLessons / totalLessons;
  const percent = Math.round(ratio * 100);

  return (
    <div className={cn("flex items-center gap-5", className)}>
      <div className="relative size-28 shrink-0">
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="-rotate-90 size-full"
        >
          <circle
            cx="60"
            cy="60"
            r={RADIUS}
            fill="none"
            strokeWidth="10"
            className="stroke-muted"
          />
          <circle
            cx="60"
            cy="60"
            r={RADIUS}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - ratio)}
            className="stroke-primary"
          />
        </svg>
        <p className="absolute inset-0 flex items-center justify-center font-heading font-semibold text-2xl tabular-nums">
          {percent}%
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
          Progresso da jornada
        </p>
        <p className="font-semibold tabular-nums">
          {completedLessons} de {totalLessons} aulas
        </p>
        <p className="text-muted-foreground text-sm tabular-nums">
          {formatStudyTime(completedMinutes)} de {formatStudyTime(totalMinutes)}{" "}
          de aula
        </p>
      </div>
    </div>
  );
}
