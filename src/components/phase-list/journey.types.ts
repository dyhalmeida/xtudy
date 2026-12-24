export type TLessonType = "video" | "text" | "link" | "quiz";

/** A Lesson as a Journey shows it, with the Learner's Lesson Completion if any. */
export interface IJourneyLesson {
  id: string;
  title: string;
  type: TLessonType;
  /** Known video length. `null` for texts, links, quizzes and unknown lengths. */
  durationMinutes: number | null;
  /**
   * XP the Lesson awards. `null` while XP does not exist yet: the row then
   * shows no XP and no completion control.
   */
  xp: number | null;
  /** Where the Lesson is watched or done, on the original platform. */
  url: string;
  /** `YYYY-MM-DD` of the Lesson Completion, `null` while pending. */
  completedOn: string | null;
  /** Lesson Group label, when the Course has one. */
  group: string | null;
  /**
   * An Archived Lesson: completed, then gone from the original platform. It
   * keeps its completion and XP but has no link to open.
   */
  archived?: boolean;
}

export interface IJourneyModule {
  id: string;
  title: string;
  courseTitle: string;
  lessons: IJourneyLesson[];
  /**
   * Set when the Lessons are not listed here, which keeps a long Journey
   * light: the Module shows its totals until its Phase loads the Lessons.
   * `lessons` is then empty.
   */
  collapsed?: {
    lessonCount: number;
    completedLessons: number;
    totalMinutes: number;
    /** Video time of the completed Lessons. */
    completedMinutes: number;
  };
}

/** The answer to a request to complete a Lesson. */
export type TLessonCompletionState =
  | { status: "idle" }
  /** `completedOn` is the `YYYY-MM-DD` the Lesson Completion counts for. */
  | { status: "completed"; completedOn: string }
  /** The day changed since the page loaded. */
  | { status: "day_not_allowed" }
  | { status: "lesson_not_found" }
  | { status: "failed" };

/**
 * What the completion control needs: the two days a Lesson can be completed
 * for, and the action that completes it from a form with `lessonId` and
 * `studyDay`.
 */
export interface ILessonCompletion {
  /** `YYYY-MM-DD` in São Paulo. */
  today: string;
  yesterday: string;
  action: (
    state: TLessonCompletionState,
    formData: FormData,
  ) => Promise<TLessonCompletionState>;
}

export type TPhaseStatus = "done" | "current" | "upcoming";

export interface IJourneyPhase {
  id: string;
  title: string;
  status: TPhaseStatus;
  modules: IJourneyModule[];
  /**
   * Set when the Modules are collapsed: where the Phase's Modules, with their
   * Lessons, load from the first time the Learner opens it. Answers
   * `{ modules: IJourneyModule[] }`.
   */
  lessonsUrl?: string;
}

export type TLessonProgress = {
  completedLessons: number;
  totalLessons: number;
  /** Study Time of the completed Lessons. */
  completedMinutes: number;
  totalMinutes: number;
};
