"use client";

import { cn } from "cn";
import { type ReactNode, useActionState } from "react";
import { RewardIcon } from "@/components/reward-icon/reward-icon";
import { REWARD_ICONS } from "@/components/reward-icon/reward-icons";
import { Button } from "@/components/ui/button";

import type {
  IRewardFormValues,
  TRewardFormAction,
  TRewardFormField,
  TRewardFormState,
} from "./reward-form.types";

export const REWARD_ICON_LABELS: Record<string, string> = {
  gift: "Presente",
  tv: "TV",
  gamepad: "Videogame",
  bed: "Cama",
  bag: "Sacola",
  clapperboard: "Cinema",
  monitor: "Computador",
};

/** Monday first. The value is the weekday number the server stores. */
const WEEKDAY_OPTIONS = [
  { value: 1, label: "Segunda" },
  { value: 2, label: "Terça" },
  { value: 3, label: "Quarta" },
  { value: 4, label: "Quinta" },
  { value: 5, label: "Sexta" },
  { value: 6, label: "Sábado" },
  { value: 0, label: "Domingo" },
];

export interface IRewardFormProps {
  action: TRewardFormAction;
  /** What the fields hold before the Learner types anything. */
  initialValues: IRewardFormValues;
  /** Sent along with the fields, such as the id of the Reward being edited. */
  hiddenFields?: Record<string, string>;
  /** Limits shown to the Learner and enforced by the browser. */
  limits: { maxNameLength: number; maxPriceXp: number; maxMinutes: number };
  submitLabel: string;
  children?: ReactNode;
}

const INITIAL_STATE: TRewardFormState = { status: "idle" };

const inputClass =
  "h-11 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-destructive text-sm">
      {message}
    </p>
  ) : null;
}

/**
 * The form to create or edit a Reward: name, icon, price and optional Reward
 * Locks. It is a plain form, so it works before the page's scripts load; the
 * server checks everything again and explains each refusal.
 */
export function RewardForm({
  action,
  initialValues,
  hiddenFields = {},
  limits,
  submitLabel,
  children,
}: IRewardFormProps) {
  // The server action goes in as it is, so the form also works before the
  // page's scripts load.
  const [state, formAction, isPending] = useActionState(action, INITIAL_STATE);
  const values =
    state.status === "invalid" || state.status === "failed"
      ? state.values
      : initialValues;
  const errors: Partial<Record<TRewardFormField, string>> =
    state.status === "invalid" ? state.errors : {};

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      {state.status === "failed" ? (
        <p role="alert" className="text-destructive text-sm">
          Não foi possível salvar. Tente de novo.
        </p>
      ) : null}
      {state.status === "reward_not_found" ? (
        <p role="alert" className="text-destructive text-sm">
          Esta recompensa não está mais na loja.
        </p>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="reward-name" className="font-medium text-sm">
          Nome
        </label>
        <input
          id="reward-name"
          name="name"
          type="text"
          required
          maxLength={limits.maxNameLength}
          defaultValue={values.name}
          placeholder="Ex.: Uma sobremesa"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? "reward-name-error" : undefined}
          className={inputClass}
        />
        <FieldError id="reward-name-error" message={errors.name} />
      </div>

      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={errors.icon ? "reward-icon-error" : undefined}
      >
        <legend className="mb-1 font-medium text-sm">Ícone</legend>
        <div className="flex flex-wrap gap-2">
          {REWARD_ICONS.map((icon) => (
            <label key={icon} className="cursor-pointer">
              <input
                type="radio"
                name="icon"
                value={icon}
                required
                defaultChecked={values.icon === icon}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-lg border bg-card px-2 py-1 pr-3 text-sm",
                  "peer-checked:border-ring peer-checked:ring-3 peer-checked:ring-ring/50",
                  "peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50",
                )}
              >
                <RewardIcon icon={icon} />
                {REWARD_ICON_LABELS[icon]}
              </span>
            </label>
          ))}
        </div>
        <FieldError id="reward-icon-error" message={errors.icon} />
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="reward-price" className="font-medium text-sm">
          Preço em XP
        </label>
        <input
          id="reward-price"
          name="priceXp"
          type="number"
          inputMode="numeric"
          required
          min={1}
          max={limits.maxPriceXp}
          step={1}
          defaultValue={values.priceXp}
          aria-invalid={errors.price ? true : undefined}
          aria-describedby={errors.price ? "reward-price-error" : undefined}
          className={cn(inputClass, "w-40")}
        />
        <FieldError id="reward-price-error" message={errors.price} />
      </div>

      <fieldset className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        <legend className="px-1 font-medium text-sm">
          Bloqueios (opcionais)
        </legend>
        <p className="text-muted-foreground text-sm">
          Um bloqueio é uma condição além do preço. Use um, os dois ou nenhum.
        </p>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="reward-minutes" className="font-medium text-sm">
            Minutos de estudo hoje
          </label>
          <input
            id="reward-minutes"
            name="minStudyMinutes"
            type="number"
            inputMode="numeric"
            min={1}
            max={limits.maxMinutes}
            step={1}
            defaultValue={values.minStudyMinutes}
            placeholder="Sem bloqueio"
            aria-invalid={errors.minutes ? true : undefined}
            aria-describedby={
              errors.minutes ? "reward-minutes-error" : undefined
            }
            className={cn(inputClass, "w-40")}
          />
          <FieldError id="reward-minutes-error" message={errors.minutes} />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium text-sm">
            Dias da semana permitidos
          </legend>
          <p className="text-muted-foreground text-xs">
            Sem nenhum dia marcado, a recompensa vale em qualquer dia.
          </p>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_OPTIONS.map((day) => (
              <label key={day.value} className="cursor-pointer">
                <input
                  type="checkbox"
                  name="weekdays"
                  value={day.value}
                  defaultChecked={values.weekdays.includes(day.value)}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "flex min-h-11 items-center rounded-lg border bg-background px-3 text-sm",
                    "peer-checked:border-ring peer-checked:bg-accent peer-checked:text-accent-foreground",
                    "peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50",
                  )}
                >
                  {day.label}
                </span>
              </label>
            ))}
          </div>
          <FieldError id="reward-weekdays-error" message={errors.weekdays} />
        </fieldset>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="h-11 px-5"
        >
          {submitLabel}
        </Button>
        {children}
      </div>
    </form>
  );
}
