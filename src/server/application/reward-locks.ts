/** A Reward Lock checked against the moment of a read or a Purchase. */
export type RewardLockStatus =
  | {
      kind: "study_minutes_today";
      /** Minutes of Study Time needed today. */
      minutes: number;
      /** Minutes still missing today, 0 once the lock is met. */
      minutesLeft: number;
      isMet: boolean;
    }
  | {
      kind: "weekdays";
      /** The weekdays it can be bought on, 0 for Sunday to 6 for Saturday. */
      weekdays: number[];
      isMet: boolean;
    };

export type RewardLocks = {
  minStudyMinutesToday: number | null;
  allowedWeekdays: number[] | null;
};

/** What a Learner has done today, in São Paulo. */
export type StudyToday = {
  studyTimeSeconds: number;
  /** 0 for Sunday to 6 for Saturday. */
  weekday: number;
};

/** Checks each of a Reward's Locks. A price is never a lock. */
export function checkRewardLocks(
  locks: RewardLocks,
  today: StudyToday,
): RewardLockStatus[] {
  const statuses: RewardLockStatus[] = [];
  if (locks.minStudyMinutesToday !== null) {
    const missingSeconds = Math.max(
      locks.minStudyMinutesToday * 60 - today.studyTimeSeconds,
      0,
    );
    statuses.push({
      kind: "study_minutes_today",
      minutes: locks.minStudyMinutesToday,
      minutesLeft: Math.ceil(missingSeconds / 60),
      isMet: missingSeconds === 0,
    });
  }
  if (locks.allowedWeekdays !== null) {
    statuses.push({
      kind: "weekdays",
      weekdays: locks.allowedWeekdays,
      isMet: locks.allowedWeekdays.includes(today.weekday),
    });
  }
  return statuses;
}
