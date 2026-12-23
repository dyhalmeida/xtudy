import type { Database } from "@/server/db/client";
import {
  cancelPurchase,
  type PurchaseCancellationResult,
} from "./cancel-purchase";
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
  type CourseMapImportResult,
  importCourseMap,
} from "./import-course-map";
import type { Learner } from "./learner";
import {
  type CourseMapPreviewResult,
  previewCourseMap,
} from "./preview-course-map";
import { type Profile, readProfile } from "./profile";
import { purchaseReward, type RewardPurchaseResult } from "./purchase-reward";
import { type ActiveJourney, readActiveJourney } from "./read-active-journey";
import { type CatalogCourse, readCatalog } from "./read-catalog";
import { type CourseOutline, readCourse } from "./read-course";
import {
  type CourseModuleDetail,
  readCourseModule,
} from "./read-course-module";
import { readStore, type Store } from "./read-store";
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
    input: CourseMapInput,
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
  readStore: (learner: Learner, now: Date) => Promise<Store>;
  purchaseReward: (
    learner: Learner,
    now: Date,
    input: { rewardId: string },
  ) => Promise<RewardPurchaseResult>;
  cancelPurchase: (
    learner: Learner,
    now: Date,
    input: { purchaseId: string },
  ) => Promise<PurchaseCancellationResult>;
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
    readStore: (learner, now) => readStore(db, learner, now),
    purchaseReward: (learner, now, input) =>
      purchaseReward(db, learner, now, input),
    cancelPurchase: (learner, now, input) =>
      cancelPurchase(db, learner, now, input),
  };
}
