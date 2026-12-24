import type { Database } from "@/server/db/client";
import {
  type AddModulesInput,
  type AddModulesResult,
  addModulesToActiveJourney,
} from "./add-modules-to-active-journey";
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
import { type CreateJourneyResult, createJourney } from "./create-journey";
import {
  type AddModuleResult,
  addModule,
  type MoveModuleResult,
  moveModule,
  type RemoveModuleResult,
  removeModule,
} from "./edit-phase-modules";
import {
  type CreatePhaseResult,
  createPhase,
  type DeletePhaseResult,
  deletePhase,
  type MovePhaseResult,
  movePhase,
  type RenamePhaseResult,
  renamePhase,
} from "./edit-phases";
import {
  type CourseMapImportInput,
  type CourseMapImportResult,
  importCourseMap,
} from "./import-course-map";
import type { Learner } from "./learner";
import {
  type ArchiveCourseResult,
  archiveCourse,
  type DeleteCourseResult,
  deleteCourse,
  type RestoreCourseResult,
  restoreCourse,
} from "./manage-courses";
import {
  type ActivateJourneyResult,
  activateJourney,
  type DeleteJourneyResult,
  deleteJourney,
  type RenameJourneyResult,
  renameJourney,
} from "./manage-journeys";
import {
  type CreateRewardResult,
  createReward,
  type DeleteRewardResult,
  deleteReward,
  type EditableReward,
  readReward,
  type UpdateRewardResult,
  updateReward,
} from "./manage-rewards";
import {
  type CourseMapPreviewResult,
  previewCourseMap,
} from "./preview-course-map";
import { type Profile, readProfile } from "./profile";
import {
  purchaseRestDay,
  type RestDayPurchaseResult,
} from "./purchase-rest-day";
import { purchaseReward, type RewardPurchaseResult } from "./purchase-reward";
import {
  type ActiveJourney,
  type JourneyModule,
  readActiveJourney,
} from "./read-active-journey";
import {
  type ArchivedCourse,
  type CatalogCourse,
  readArchivedCourses,
  readCatalog,
} from "./read-catalog";
import { type Consistency, readConsistency } from "./read-consistency";
import { type CourseOutline, readCourse } from "./read-course";
import {
  type CourseModuleDetail,
  readCourseModule,
} from "./read-course-module";
import {
  type JourneyDetail,
  type JourneySummary,
  listJourneys,
  readJourney,
} from "./read-journeys";
import { readPhaseLessons } from "./read-phase-lessons";
import { readStore, type Store } from "./read-store";
import { type LearnerXp, readXp } from "./read-xp";
import type { RewardInput } from "./reward-input";
import {
  type RestDayScheduleResult,
  scheduleRestDay,
} from "./schedule-rest-day";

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
  readArchivedCourses: (
    learner: Learner,
    now: Date,
  ) => Promise<ArchivedCourse[]>;
  archiveCourse: (
    learner: Learner,
    now: Date,
    input: { courseId: string },
  ) => Promise<ArchiveCourseResult>;
  restoreCourse: (
    learner: Learner,
    now: Date,
    input: { courseId: string },
  ) => Promise<RestoreCourseResult>;
  deleteCourse: (
    learner: Learner,
    now: Date,
    input: { courseId: string },
  ) => Promise<DeleteCourseResult>;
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
  readPhaseLessons: (
    learner: Learner,
    now: Date,
    input: { phaseId: string },
  ) => Promise<JourneyModule[] | null>;
  createJourney: (
    learner: Learner,
    now: Date,
    input: { title: string },
  ) => Promise<CreateJourneyResult>;
  listJourneys: (learner: Learner, now: Date) => Promise<JourneySummary[]>;
  readJourney: (
    learner: Learner,
    now: Date,
    input: { journeyId: string },
  ) => Promise<JourneyDetail | null>;
  renameJourney: (
    learner: Learner,
    now: Date,
    input: { journeyId: string; title: string },
  ) => Promise<RenameJourneyResult>;
  activateJourney: (
    learner: Learner,
    now: Date,
    input: { journeyId: string },
  ) => Promise<ActivateJourneyResult>;
  deleteJourney: (
    learner: Learner,
    now: Date,
    input: { journeyId: string },
  ) => Promise<DeleteJourneyResult>;
  createPhase: (
    learner: Learner,
    now: Date,
    input: { journeyId: string; title: string },
  ) => Promise<CreatePhaseResult>;
  renamePhase: (
    learner: Learner,
    now: Date,
    input: { journeyId: string; phaseId: string; title: string },
  ) => Promise<RenamePhaseResult>;
  movePhase: (
    learner: Learner,
    now: Date,
    input: { journeyId: string; phaseId: string; toIndex: number },
  ) => Promise<MovePhaseResult>;
  deletePhase: (
    learner: Learner,
    now: Date,
    input: { journeyId: string; phaseId: string },
  ) => Promise<DeletePhaseResult>;
  addModule: (
    learner: Learner,
    now: Date,
    input: { journeyId: string; phaseId: string; moduleId: string },
  ) => Promise<AddModuleResult>;
  moveModule: (
    learner: Learner,
    now: Date,
    input: {
      journeyId: string;
      moduleId: string;
      toPhaseId: string;
      toIndex: number;
    },
  ) => Promise<MoveModuleResult>;
  removeModule: (
    learner: Learner,
    now: Date,
    input: { journeyId: string; moduleId: string },
  ) => Promise<RemoveModuleResult>;
  completeLesson: (
    learner: Learner,
    now: Date,
    input: LessonCompletionInput,
  ) => Promise<LessonCompletionResult>;
  readXp: (learner: Learner, now: Date) => Promise<LearnerXp>;
  readConsistency: (learner: Learner, now: Date) => Promise<Consistency>;
  readStore: (learner: Learner, now: Date) => Promise<Store>;
  purchaseReward: (
    learner: Learner,
    now: Date,
    input: { rewardId: string },
  ) => Promise<RewardPurchaseResult>;
  createReward: (
    learner: Learner,
    now: Date,
    input: RewardInput,
  ) => Promise<CreateRewardResult>;
  updateReward: (
    learner: Learner,
    now: Date,
    input: RewardInput & { rewardId: string },
  ) => Promise<UpdateRewardResult>;
  deleteReward: (
    learner: Learner,
    now: Date,
    input: { rewardId: string },
  ) => Promise<DeleteRewardResult>;
  readReward: (
    learner: Learner,
    now: Date,
    input: { rewardId: string },
  ) => Promise<EditableReward | null>;
  cancelPurchase: (
    learner: Learner,
    now: Date,
    input: { purchaseId: string },
  ) => Promise<PurchaseCancellationResult>;
  purchaseRestDay: (
    learner: Learner,
    now: Date,
  ) => Promise<RestDayPurchaseResult>;
  scheduleRestDay: (
    learner: Learner,
    now: Date,
    input: { day: string },
  ) => Promise<RestDayScheduleResult>;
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
    readArchivedCourses: (learner, now) =>
      readArchivedCourses(db, learner, now),
    archiveCourse: (learner, now, input) =>
      archiveCourse(db, learner, now, input),
    restoreCourse: (learner, now, input) =>
      restoreCourse(db, learner, now, input),
    deleteCourse: (learner, now, input) =>
      deleteCourse(db, learner, now, input),
    readCourse: (learner, now, input) => readCourse(db, learner, now, input),
    readCourseModule: (learner, now, input) =>
      readCourseModule(db, learner, now, input),
    createDefaultJourney: (learner, now, input) =>
      createDefaultJourney(db, learner, now, input),
    readActiveJourney: (learner, now) => readActiveJourney(db, learner, now),
    readPhaseLessons: (learner, now, input) =>
      readPhaseLessons(db, learner, now, input),
    createJourney: (learner, now, input) =>
      createJourney(db, learner, now, input),
    listJourneys: (learner, now) => listJourneys(db, learner, now),
    readJourney: (learner, now, input) => readJourney(db, learner, now, input),
    renameJourney: (learner, now, input) =>
      renameJourney(db, learner, now, input),
    activateJourney: (learner, now, input) =>
      activateJourney(db, learner, now, input),
    deleteJourney: (learner, now, input) =>
      deleteJourney(db, learner, now, input),
    createPhase: (learner, now, input) => createPhase(db, learner, now, input),
    renamePhase: (learner, now, input) => renamePhase(db, learner, now, input),
    movePhase: (learner, now, input) => movePhase(db, learner, now, input),
    deletePhase: (learner, now, input) => deletePhase(db, learner, now, input),
    addModule: (learner, now, input) => addModule(db, learner, now, input),
    moveModule: (learner, now, input) => moveModule(db, learner, now, input),
    removeModule: (learner, now, input) =>
      removeModule(db, learner, now, input),
    completeLesson: (learner, now, input) =>
      completeLesson(db, learner, now, input),
    readXp: (learner, now) => readXp(db, learner, now),
    readConsistency: (learner, now) => readConsistency(db, learner, now),
    readStore: (learner, now) => readStore(db, learner, now),
    purchaseReward: (learner, now, input) =>
      purchaseReward(db, learner, now, input),
    createReward: (learner, now, input) =>
      createReward(db, learner, now, input),
    updateReward: (learner, now, input) =>
      updateReward(db, learner, now, input),
    deleteReward: (learner, now, input) =>
      deleteReward(db, learner, now, input),
    readReward: (learner, now, input) => readReward(db, learner, now, input),
    cancelPurchase: (learner, now, input) =>
      cancelPurchase(db, learner, now, input),
    purchaseRestDay: (learner, now) => purchaseRestDay(db, learner, now),
    scheduleRestDay: (learner, now, input) =>
      scheduleRestDay(db, learner, now, input),
    addModulesToActiveJourney: (learner, now, input) =>
      addModulesToActiveJourney(db, learner, now, input),
  };
}
