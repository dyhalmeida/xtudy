/** What the Learner typed, kept as text so a refused form comes back as it was. */
export interface IRewardFormValues {
  name: string;
  icon: string;
  priceXp: string;
  minStudyMinutes: string;
  /** 0 for Sunday to 6 for Saturday. */
  weekdays: number[];
}

export type TRewardFormField =
  "name" | "icon" | "price" | "minutes" | "weekdays";

/** What happened to the last attempt to save a Reward. */
export type TRewardFormState =
  | { status: "idle" }
  /** Refused: one message in pt-BR per field that is wrong. */
  | {
      status: "invalid";
      errors: Partial<Record<TRewardFormField, string>>;
      values: IRewardFormValues;
    }
  | { status: "reward_not_found" }
  | { status: "failed"; values: IRewardFormValues };

/** Saves the Reward the form describes. Redirects when it works. */
export type TRewardFormAction = (
  state: TRewardFormState,
  formData: FormData,
) => Promise<TRewardFormState>;
