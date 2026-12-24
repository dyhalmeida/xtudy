import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Columns are snake_case in PostgreSQL: the client and drizzle-kit both use
// `casing: "snake_case"`, so property names stay in camelCase here.

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/**
 * A person who studies through the platform. Better Auth manages this table as
 * its user model, so its columns follow Better Auth's user schema.
 */
export const learner = pgTable("learner", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  githubId: text().notNull().unique("learner_github_id_unique"),
  githubLogin: text().notNull(),
  /**
   * When the Store gave the Learner the starter Rewards. Set once, in the same
   * transaction that creates them, so a starter Reward the Learner deletes
   * never comes back.
   */
  starterRewardsSeededAt: timestamp({ withTimezone: true }),
  ...timestamps,
});

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    learnerId: text()
      .notNull()
      .references(() => learner.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [index().on(table.learnerId)],
);

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    learnerId: text()
      .notNull()
      .references(() => learner.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    ...timestamps,
  },
  (table) => [
    index().on(table.learnerId),
    uniqueIndex().on(table.providerId, table.accountId),
  ],
);

export const verification = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index().on(table.identifier)],
);

// Catalog. Each Learner owns a private copy of every Course they import
// (ADR 0003), so a Course belongs to one Learner and everything below it
// belongs to that Course. Only what the Course Map schema allows is stored
// (ADR 0001), and every item keeps its `sourceId` so a re-import can match it.

export const course = pgTable(
  "course",
  {
    id: uuid().primaryKey().defaultRandom(),
    learnerId: text()
      .notNull()
      .references(() => learner.id, { onDelete: "cascade" }),
    sourceId: text().notNull(),
    title: text().notNull(),
    url: text().notNull(),
    /**
     * When the Learner archived the Course. It leaves the Catalog list and the
     * module picker but keeps its Lessons, completions and the Modules already
     * in Journeys. Not the same as `lesson.archived_at`, which marks a Lesson
     * that left the original platform.
     */
    archivedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [uniqueIndex().on(table.learnerId, table.sourceId)],
);

/** A Course's own grouping of Modules, such as a learning path. */
export const courseSection = pgTable(
  "course_section",
  {
    id: uuid().primaryKey().defaultRandom(),
    courseId: uuid()
      .notNull()
      .references(() => course.id, { onDelete: "cascade" }),
    sourceId: text().notNull(),
    title: text().notNull(),
    position: integer().notNull(),
  },
  (table) => [uniqueIndex().on(table.courseId, table.sourceId)],
);

export const courseModule = pgTable(
  "course_module",
  {
    id: uuid().primaryKey().defaultRandom(),
    courseId: uuid()
      .notNull()
      .references(() => course.id, { onDelete: "cascade" }),
    /** Null when the Course Map has no sections. */
    sectionId: uuid().references(() => courseSection.id, {
      onDelete: "cascade",
    }),
    sourceId: text().notNull(),
    title: text().notNull(),
    /** Order of the Module in the whole Course, from 0. */
    position: integer().notNull(),
  },
  (table) => [
    uniqueIndex().on(table.courseId, table.sourceId),
    index().on(table.sectionId),
  ],
);

export const lessonType = pgEnum("lesson_type", [
  "video",
  "text",
  "link",
  "quiz",
]);

export const lesson = pgTable(
  "lesson",
  {
    id: uuid().primaryKey().defaultRandom(),
    courseId: uuid()
      .notNull()
      .references(() => course.id, { onDelete: "cascade" }),
    moduleId: uuid()
      .notNull()
      .references(() => courseModule.id, { onDelete: "cascade" }),
    sourceId: text().notNull(),
    title: text().notNull(),
    type: lessonType().notNull(),
    url: text().notNull(),
    /** Lesson Group label, when the platform gives one. */
    groupLabel: text(),
    /** Only videos have one, and it may be unknown. */
    durationSeconds: integer(),
    /** Order of the Lesson inside its Module, from 0. */
    position: integer().notNull(),
    /**
     * When a re-import found the Lesson gone from the original platform. Only
     * a completed Lesson is archived, so its Lesson Completion and XP survive;
     * one without a completion is deleted instead. Null while it is active.
     */
    archivedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex().on(table.courseId, table.sourceId),
    index().on(table.moduleId),
  ],
);

// Journeys (ADR 0002). A Journey is the Learner's own plan over Catalog data:
// Phases hold whole Modules by id, so a later ticket can mix Modules from
// several Courses and reorder them, and progress can be counted per Module,
// Phase and Journey by joining down to Lessons.

export const journey = pgTable(
  "journey",
  {
    id: uuid().primaryKey().defaultRandom(),
    learnerId: text()
      .notNull()
      .references(() => learner.id, { onDelete: "cascade" }),
    title: text().notNull(),
    /** The Active Journey. See the migration for how "exactly one" is held. */
    active: boolean().notNull().default(false),
    ...timestamps,
  },
  (table) => [
    index().on(table.learnerId),
    // At most one Active Journey per Learner. The migration adds a deferred
    // trigger so that a Learner with Journeys always has one.
    uniqueIndex("journey_one_active_per_learner")
      .on(table.learnerId)
      .where(sql`${table.active}`),
  ],
);

export const phase = pgTable(
  "phase",
  {
    id: uuid().primaryKey().defaultRandom(),
    journeyId: uuid()
      .notNull()
      .references(() => journey.id, { onDelete: "cascade" }),
    title: text().notNull(),
    /** Order of the Phase in the Journey, from 0. */
    position: integer().notNull(),
  },
  (table) => [
    index().on(table.journeyId, table.position),
    // Target of the composite key of `phase_module`.
    unique().on(table.id, table.journeyId),
  ],
);

export const phaseModule = pgTable(
  "phase_module",
  {
    id: uuid().primaryKey().defaultRandom(),
    phaseId: uuid().notNull(),
    /**
     * Repeated from the Phase so a Module can appear once per Journey. The
     * composite key below makes it the Journey of that very Phase.
     */
    journeyId: uuid()
      .notNull()
      .references(() => journey.id, { onDelete: "cascade" }),
    moduleId: uuid()
      .notNull()
      .references(() => courseModule.id, { onDelete: "cascade" }),
    /** Order of the Module inside its Phase, from 0. */
    position: integer().notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.phaseId, table.journeyId],
      foreignColumns: [phase.id, phase.journeyId],
    }).onDelete("cascade"),
    uniqueIndex().on(table.journeyId, table.moduleId),
    index().on(table.phaseId, table.position),
    index().on(table.moduleId),
  ],
);

// Progress. A Lesson Completion belongs to the Learner and the Lesson, never
// to a Journey, so it counts once across all of them. Its XP and Study Time
// are fixed when it is made, so a later change to the Lesson's duration
// leaves them alone.

export const lessonCompletion = pgTable(
  "lesson_completion",
  {
    id: uuid().primaryKey().defaultRandom(),
    learnerId: text()
      .notNull()
      .references(() => learner.id, { onDelete: "cascade" }),
    /**
     * `no action`, so deleting a completed Lesson, or a Course holding one,
     * fails instead of taking the completion and its XP along. The check runs
     * at the end of the statement, after cascades, so deleting the Learner
     * still removes everything they own.
     */
    lessonId: uuid()
      .notNull()
      .references(() => lesson.id, { onDelete: "no action" }),
    /** The calendar day in São Paulo the completion counts for. */
    studyDay: date({ mode: "string" }).notNull(),
    xp: integer().notNull(),
    studyTimeSeconds: integer().notNull(),
    completedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [
    // A Lesson is completed once, however many Journeys hold it.
    uniqueIndex().on(table.lessonId),
    index().on(table.learnerId, table.studyDay),
    check("lesson_completion_xp_positive", sql`${table.xp} >= 1`),
    check(
      "lesson_completion_study_time_not_negative",
      sql`${table.studyTimeSeconds} >= 0`,
    ),
  ],
);

// Store. A Reward belongs to one Learner. Its Reward Locks are columns of
// its own: a minimum Study Time today and the weekdays it can be bought on,
// both in São Paulo. A Purchase copies the name and price of what was bought,
// so editing or deleting a Reward later never rewrites the history.

export const rewardIcon = pgEnum("reward_icon", [
  "tv",
  "gamepad",
  "bed",
  "bag",
  "clapperboard",
  "monitor",
  "gift",
]);

export const reward = pgTable(
  "reward",
  {
    id: uuid().primaryKey().defaultRandom(),
    learnerId: text()
      .notNull()
      .references(() => learner.id, { onDelete: "cascade" }),
    name: text().notNull(),
    icon: rewardIcon().notNull(),
    priceXp: integer().notNull(),
    /** Reward Lock: minutes of Study Time needed today. Null for none. */
    minStudyMinutesToday: integer(),
    /**
     * Reward Lock: the weekdays it can be bought on, 0 for Sunday to 6 for
     * Saturday. Null for any day.
     */
    allowedWeekdays: integer().array(),
    ...timestamps,
  },
  (table) => [
    index().on(table.learnerId),
    check("reward_price_positive", sql`${table.priceXp} >= 1`),
    check(
      "reward_min_study_minutes_positive",
      sql`${table.minStudyMinutesToday} >= 1`,
    ),
    check(
      "reward_allowed_weekdays_valid",
      sql`cardinality(${table.allowedWeekdays}) >= 1 and ${table.allowedWeekdays} <@ array[0, 1, 2, 3, 4, 5, 6]`,
    ),
  ],
);

/** What a Purchase bought: a Reward or a Rest Day. */
export const purchaseKind = pgEnum("purchase_kind", ["reward", "rest_day"]);

export const purchase = pgTable(
  "purchase",
  {
    id: uuid().primaryKey().defaultRandom(),
    learnerId: text()
      .notNull()
      .references(() => learner.id, { onDelete: "cascade" }),
    kind: purchaseKind().notNull(),
    /** Null once the Reward is deleted: the Purchase keeps its own copy. */
    rewardId: uuid().references(() => reward.id, { onDelete: "set null" }),
    /** The name of what was bought, as it was at that moment. */
    itemName: text().notNull(),
    /** The price in force at that moment, refunded in full on cancellation. */
    pricePaidXp: integer().notNull(),
    purchasedAt: timestamp({ withTimezone: true }).notNull(),
    /** The calendar day in São Paulo it was made, the only day to cancel it. */
    purchaseDay: date({ mode: "string" }).notNull(),
    cancelledAt: timestamp({ withTimezone: true }),
    /**
     * The calendar day in São Paulo a Rest Day is scheduled for, or null while
     * it waits in stock. Once that day is a Study Day, the Rest Day is back in
     * stock and can be scheduled again: see docs/adr/0007.
     */
    scheduledDay: date({ mode: "string" }),
  },
  (table) => [
    index().on(table.learnerId, table.purchasedAt),
    index().on(table.rewardId),
    check("purchase_price_paid_positive", sql`${table.pricePaidXp} >= 1`),
    // Written against 'reward' because a value added to an enum cannot be
    // used in the transaction that adds it, and migrations run in one.
    check(
      "purchase_only_rest_days_are_scheduled",
      sql`${table.kind} <> 'reward' or ${table.scheduledDay} is null`,
    ),
  ],
);
