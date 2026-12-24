import type {
  IRewardFormValues,
  TRewardFormField,
} from "@/components/reward-form/reward-form.types";
import { formatXp } from "@/lib/format-xp";
import {
  MAX_REWARD_LOCK_MINUTES,
  MAX_REWARD_NAME_LENGTH,
  MAX_REWARD_PRICE_XP,
  type RewardInput,
  type RewardIssue,
} from "@/server/application/reward-input";

export const REWARD_FORM_LIMITS = {
  maxNameLength: MAX_REWARD_NAME_LENGTH,
  maxPriceXp: MAX_REWARD_PRICE_XP,
  maxMinutes: MAX_REWARD_LOCK_MINUTES,
};

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

const WHOLE_NUMBER = /^\d{1,15}$/;

/** A whole number written with digits only, or NaN for anything else. */
function wholeNumber(value: string): number {
  const trimmed = value.trim();
  return WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/**
 * What the Reward form sent: the text as typed, to show it again if it is
 * refused, and the data as the application layer takes it. A weekday or a
 * number that is not one comes through as NaN, so the layer refuses it.
 */
export function readRewardForm(formData: FormData): {
  values: IRewardFormValues;
  input: RewardInput;
} {
  const weekdays = formData
    .getAll("weekdays")
    .filter((value): value is string => typeof value === "string")
    .map(wholeNumber);
  const minutes = text(formData, "minStudyMinutes").trim();
  const values: IRewardFormValues = {
    name: text(formData, "name"),
    icon: text(formData, "icon"),
    priceXp: text(formData, "priceXp"),
    minStudyMinutes: minutes,
    weekdays: weekdays.filter(Number.isFinite),
  };
  return {
    values,
    input: {
      name: values.name,
      icon: values.icon,
      priceXp: wholeNumber(values.priceXp),
      minStudyMinutesToday: minutes === "" ? null : wholeNumber(minutes),
      allowedWeekdays: weekdays.length === 0 ? null : weekdays,
    },
  };
}

const MESSAGES: Record<RewardIssue, [TRewardFormField, string]> = {
  name_required: ["name", "Dê um nome à recompensa."],
  name_too_long: [
    "name",
    `Use um nome com até ${MAX_REWARD_NAME_LENGTH} caracteres.`,
  ],
  name_invalid: ["name", "O nome tem um caractere que não pode ser salvo."],
  icon_invalid: ["icon", "Escolha um dos ícones."],
  price_invalid: [
    "price",
    `Informe um preço em XP, número inteiro de 1 a ${formatXp(MAX_REWARD_PRICE_XP)}.`,
  ],
  minutes_invalid: [
    "minutes",
    `Informe os minutos como um número inteiro de 1 a ${formatXp(MAX_REWARD_LOCK_MINUTES)}, ou deixe em branco.`,
  ],
  weekdays_invalid: ["weekdays", "Escolha dias da semana válidos."],
};

/** One pt-BR message per field the application layer found wrong. */
export function describeRewardIssues(
  issues: RewardIssue[],
): Partial<Record<TRewardFormField, string>> {
  const errors: Partial<Record<TRewardFormField, string>> = {};
  for (const issue of issues) {
    const [field, message] = MESSAGES[issue];
    errors[field] ??= message;
  }
  return errors;
}
