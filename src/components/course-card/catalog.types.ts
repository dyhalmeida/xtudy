import type { TLessonType } from "@/components/phase-list/journey.types";

export interface ICatalogLesson {
  id: string;
  title: string;
  type: TLessonType;
  durationMinutes: number | null;
  /** Lesson Group label, when the Course has one. */
  group: string | null;
  isCompleted: boolean;
  /** Completed, then removed from the original platform. */
  isArchived: boolean;
}

export interface ICatalogModule {
  id: string;
  title: string;
  lessons: ICatalogLesson[];
}

export interface ICatalogCourse {
  id: string;
  title: string;
  /** Host of the original platform, such as "cursos.exemplo.com". */
  sourceHost: string;
  isArchived: boolean;
  isInActiveJourney: boolean;
  modules: ICatalogModule[];
}
