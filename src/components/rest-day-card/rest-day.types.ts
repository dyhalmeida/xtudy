/** What happened to the last attempt to buy a Rest Day from its card. */
export type TRestDayPurchaseState =
  | { status: "idle" }
  | { status: "purchased" }
  /** The stock already holds as many unused Rest Days as it can. */
  | { status: "stock_full"; stockLimit: number }
  | { status: "insufficient_xp"; missingXp: number }
  | { status: "failed" };

/** Buys a Rest Day. */
export type TRestDayPurchaseAction = (
  state: TRestDayPurchaseState,
  formData: FormData,
) => Promise<TRestDayPurchaseState>;

/** What happened to the last attempt to schedule a Rest Day. */
export type TRestDayScheduleState =
  | { status: "idle" }
  | { status: "scheduled"; day: string }
  | { status: "invalid_day" }
  | { status: "day_in_past" }
  | { status: "no_rest_day_ready" }
  | { status: "day_already_studied" }
  /** Another Rest Day falls within `spacingDays` days of the chosen one. */
  | { status: "too_close"; conflictingDay: string; spacingDays: number }
  | { status: "failed" };

/** Schedules a Rest Day in stock for the form's `day`, as `YYYY-MM-DD`. */
export type TRestDayScheduleAction = (
  state: TRestDayScheduleState,
  formData: FormData,
) => Promise<TRestDayScheduleState>;
