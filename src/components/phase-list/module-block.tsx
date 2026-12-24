import { cn } from "cn";
import { LessonRow } from "@/components/lesson-row/lesson-row";
import { formatStudyTime } from "@/lib/format-study-time";

import type {
  IJourneyLesson,
  IJourneyModule,
  ILessonCompletion,
} from "./journey.types";
import { moduleProgress } from "./lesson-progress";

export interface IModuleBlockProps {
  module: IJourneyModule;
  /** Lets the Learner complete the listed Lessons. */
  completion: ILessonCompletion | undefined;
}

/**
 * A Module of a Phase: its Lessons by Lesson Group, or only its totals while
 * it is collapsed.
 */
export function ModuleBlock({ module, completion }: IModuleBlockProps) {
  const progress = moduleProgress(module);
  const groups = groupLessons(module.lessons);

  return (
    // Off-screen Modules skip layout and paint. `auto` in the intrinsic size
    // keeps the height once a Module was rendered.
    <section
      className={cn(
        "flex flex-col gap-1",
        module.collapsed
          ? null
          : "[contain-intrinsic-size:auto_24rem] [content-visibility:auto]",
      )}
    >
      <p className="text-accent-foreground text-xs">{module.courseTitle}</p>
      <h4 className="font-semibold">{module.title}</h4>
      <p className="text-muted-foreground text-xs tabular-nums">
        {progress.completedLessons} de {progress.totalLessons} aulas ·{" "}
        {formatStudyTime(progress.totalMinutes)}
      </p>
      {groups.map((group) => (
        <div key={group.key} className="mt-2">
          {group.label ? (
            <p className="mt-1 font-medium text-muted-foreground text-xs uppercase tracking-wider">
              {group.label}
            </p>
          ) : null}
          <ul className="divide-y">
            {group.lessons.map((lesson) => (
              <LessonRow
                key={lesson.id}
                lesson={lesson}
                completion={completion}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

type TLessonRun = {
  key: string;
  label: string | null;
  lessons: IJourneyLesson[];
};

/** Splits a Module's Lessons into runs that share a Lesson Group label. */
function groupLessons(lessons: IJourneyLesson[]): TLessonRun[] {
  const runs: TLessonRun[] = [];
  for (const lesson of lessons) {
    const last = runs.at(-1);
    if (last && last.label === lesson.group) {
      last.lessons.push(lesson);
      continue;
    }
    runs.push({ key: lesson.id, label: lesson.group, lessons: [lesson] });
  }
  return runs;
}
