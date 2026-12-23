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
}

export interface IJourneyModule {
  id: string;
  title: string;
  courseTitle: string;
  lessons: IJourneyLesson[];
  /**
   * Set when the Lessons are not listed here, which keeps a long Journey
   * light: the Module shows its totals and a link to where its Lessons are.
   * `lessons` is then empty.
   */
  collapsed?: {
    lessonCount: number;
    totalMinutes: number;
    /** Page that lists the Module's Lessons. */
    href: string;
  };
}

export type TPhaseStatus = "done" | "current" | "upcoming";

export interface IJourneyPhase {
  id: string;
  title: string;
  status: TPhaseStatus;
  modules: IJourneyModule[];
}

export type TLessonProgress = {
  completedLessons: number;
  totalLessons: number;
  /** Study Time of the completed Lessons. */
  completedMinutes: number;
  totalMinutes: number;
};
