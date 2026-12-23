import type { Database } from "@/server/db/client";
import {
  type AddModulesInput,
  type AddModulesResult,
  addModulesToActiveJourney,
} from "./add-modules-to-active-journey";
import {
  completeLesson,
  type LessonCompletionInput,
  type LessonCompletionResult,
} from "./complete-lesson";
import type { CourseMapInput } from "./course-map-input";
import {
  createDefaultJourney,
  type DefaultJourneyResult,
} from "./create-default-journey";
import {
  type CourseMapImportInput,
  type CourseMapImportResult,
  importCourseMap,
} from "./import-course-map";
import type { Learner } from "./learner";
import {
  type CourseMapPreviewResult,
  previewCourseMap,
} from "./preview-course-map";
import { type Profile, readProfile } from "./profile";
import { type ActiveJourney, readActiveJourney } from "./read-active-journey";
import { type CatalogCourse, readCatalog } from "./read-catalog";
import { type CourseOutline, readCourse } from "./read-course";
import {
  type CourseModuleDetail,
  readCourseModule,
} from "./read-course-module";
import { type LearnerXp, readXp } from "./read-xp";

/**
 * The application layer: every system operation the app offers. Each one
 * receives the Learner it runs for and the current time, and touches only that
 * Learner's data. Pages and server actions call these, never the database.
 */
export type Application = {
  readProfile: (learner: Learner, now: Date) => Promise<Profile>;
  previewCourseMap: (
    learner: Learner,
    now: Date,
    input: CourseMapInput,
  ) => Promise<CourseMapPreviewResult>;
  importCourseMap: (
    learner: Learner,
    now: Date,
    input: CourseMapImportInput,
  ) => Promise<CourseMapImportResult>;
  readCatalog: (learner: Learner, now: Date) => Promise<CatalogCourse[]>;
  readCourse: (
    learner: Learner,
    now: Date,
    input: { courseId: string },
  ) => Promise<CourseOutline | null>;
  readCourseModule: (
    learner: Learner,
    now: Date,
    input: { courseId: string; moduleId: string },
  ) => Promise<CourseModuleDetail | null>;
  createDefaultJourney: (
    learner: Learner,
    now: Date,
    input: { courseId: string },
  ) => Promise<DefaultJourneyResult>;
  readActiveJourney: (
    learner: Learner,
    now: Date,
  ) => Promise<ActiveJourney | null>;
  completeLesson: (
    learner: Learner,
    now: Date,
    input: LessonCompletionInput,
  ) => Promise<LessonCompletionResult>;
  readXp: (learner: Learner, now: Date) => Promise<LearnerXp>;
  addModulesToActiveJourney: (
    learner: Learner,
    now: Date,
    input: AddModulesInput,
  ) => Promise<AddModulesResult>;
};

export function createApplication(db: Database): Application {
  return {
    readProfile: (learner, now) => readProfile(db, learner, now),
    previewCourseMap: (learner, now, input) =>
      previewCourseMap(db, learner, now, input),
    importCourseMap: (learner, now, input) =>
      importCourseMap(db, learner, now, input),
    readCatalog: (learner, now) => readCatalog(db, learner, now),
    readCourse: (learner, now, input) => readCourse(db, learner, now, input),
    readCourseModule: (learner, now, input) =>
      readCourseModule(db, learner, now, input),
    createDefaultJourney: (learner, now, input) =>
      createDefaultJourney(db, learner, now, input),
    readActiveJourney: (learner, now) => readActiveJourney(db, learner, now),
    completeLesson: (learner, now, input) =>
      completeLesson(db, learner, now, input),
    readXp: (learner, now) => readXp(db, learner, now),
    addModulesToActiveJourney: (learner, now, input) =>
      addModulesToActiveJourney(db, learner, now, input),
  };
}
