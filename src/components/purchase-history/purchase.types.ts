/** A Purchase of a Reward or Rest Day, with the price in force at that moment. */
export interface IPurchase {
  id: string;
  itemName: string;
  pricePaidXp: number;
  /** `YYYY-MM-DD` in the Learner's time zone. */
  purchasedOn: string;
  /** Cancelled with a refund. It stays in the history. */
  isCancelled?: boolean;
}

/** What happened to the last attempt to cancel a Purchase. */
export type TPurchaseCancellationState =
  | { status: "idle" }
  | { status: "cancelled" }
  /** The day the Purchase was made is over. */
  | { status: "cancellation_closed" }
  | { status: "already_cancelled" }
  /** A Rest Day whose day went by without study. */
  | { status: "rest_day_used" }
  | { status: "purchase_not_found" }
  | { status: "failed" };

/** Cancels the Purchase whose id comes in the form's `purchaseId`. */
export type TPurchaseCancellationAction = (
  state: TPurchaseCancellationState,
  formData: FormData,
) => Promise<TPurchaseCancellationState>;
