/** One calendar day of a Learner, as the Consistency Panel needs it. */
export interface IConsistencyDay {
  /** `YYYY-MM-DD` in the Learner's time zone. */
  date: string;
  studyMinutes: number;
  isStudyDay: boolean;
  isRestDay: boolean;
}

export type TConsistencyLevel = 0 | 1 | 2 | 3 | 4;

export type TConsistencyCell = IConsistencyDay & {
  isToday: boolean;
  isFuture: boolean;
};

export type TConsistencySlot = {
  date: string;
  /** `null` for a future day with nothing planned, which is left blank. */
  cell: TConsistencyCell | null;
};

export type TConsistencyWeek = {
  /** The Sunday that opens the week. */
  start: string;
  /** Set on the first week of each month, for the month row. */
  monthLabel: string | null;
  /** Seven slots from Sunday to Saturday. */
  slots: TConsistencySlot[];
};
