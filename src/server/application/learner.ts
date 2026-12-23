/**
 * The Learner an operation runs for. Pages and server actions get it from the
 * session; every operation reads and changes only this Learner's data.
 */
export type Learner = { readonly id: string };

export class LearnerNotFoundError extends Error {
  constructor(learner: Learner) {
    super(`Learner ${learner.id} is not registered`);
    this.name = "LearnerNotFoundError";
  }
}
