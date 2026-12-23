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
