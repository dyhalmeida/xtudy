"use client";

import { cn } from "cn";
import { MoonIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatLongDay } from "@/lib/calendar-day";
import { formatXp } from "@/lib/format-xp";

import type {
  TRestDayPurchaseAction,
  TRestDayPurchaseState,
  TRestDayScheduleAction,
  TRestDayScheduleState,
} from "./rest-day.types";

export interface IRestDayCardProps {
  priceXp: number;
  /** Rest Days owned and not used, scheduled or not. */
  inStock: number;
  stockLimit: number;
  /** `YYYY-MM-DD` of Rest Days already scheduled. */
  scheduled: string[];
  /** Rest Days in stock and not scheduled. Defaults to the unscheduled rest. */
  readyToSchedule?: number;
  xpBalance: number;
  /** `YYYY-MM-DD`, the first day a Rest Day can be scheduled for. */
  today?: string;
  /** Buys a Rest Day. Without it the button does nothing, as in samples. */
  buyAction?: TRestDayPurchaseAction;
  /** Schedules a Rest Day. Without it the button does nothing. */
  scheduleAction?: TRestDayScheduleAction;
  className?: string;
}

const IDLE_PURCHASE: TRestDayPurchaseState = { status: "idle" };
const IDLE_SCHEDULE: TRestDayScheduleState = { status: "idle" };

function describePurchaseRefusal(state: TRestDayPurchaseState): string | null {
  switch (state.status) {
    case "stock_full":
      return `O estoque já tem ${state.stockLimit} dias de descanso.`;
    case "insufficient_xp":
      return `Saldo insuficiente agora: faltam ${formatXp(state.missingXp)} XP.`;
    case "failed":
      return "Não foi possível comprar. Tente de novo.";
    default:
      return null;
  }
}

function describeScheduleRefusal(state: TRestDayScheduleState): string | null {
  switch (state.status) {
    case "invalid_day":
      return "Escolha uma data válida.";
    case "day_in_past":
      return "Escolha hoje ou uma data futura.";
    case "no_rest_day_ready":
      return "Nenhum dia de descanso livre no estoque. Compre um para agendar.";
    case "day_already_studied":
      return "Você já estudou nesse dia, então ele não precisa de descanso.";
    case "too_close":
      return `Já há um dia de descanso em ${formatLongDay(state.conflictingDay)}. Deixe pelo menos ${state.spacingDays} dias entre eles.`;
    case "failed":
      return "Não foi possível agendar. Tente de novo.";
    default:
      return null;
  }
}

/** Runs a form action, turning an unexpected error into a `failed` state. */
function guarded<TState>(
  action: ((state: TState, formData: FormData) => Promise<TState>) | undefined,
  failed: TState,
) {
  return async (previous: TState, formData: FormData): Promise<TState> => {
    if (!action) return previous;
    try {
      return await action(previous, formData);
    } catch (error) {
      // A signed-out Learner is redirected to sign in: let Next.js do it.
      unstable_rethrow(error);
      return failed;
    }
  };
}

export function RestDayCard({
  priceXp,
  inStock,
  stockLimit,
  scheduled,
  readyToSchedule = Math.max(inStock - scheduled.length, 0),
  xpBalance,
  today,
  buyAction,
  scheduleAction,
  className,
}: IRestDayCardProps) {
  const titleId = useId();
  const dayId = useId();
  const [purchaseState, buyFormAction, isBuying] = useActionState(
    guarded(buyAction, { status: "failed" }),
    IDLE_PURCHASE,
  );
  const [scheduleState, scheduleFormAction, isScheduling] = useActionState(
    guarded(scheduleAction, { status: "failed" }),
    IDLE_SCHEDULE,
  );
  const isFull = inStock >= stockLimit;
  const canBuy = !isFull && xpBalance >= priceXp;
  const canSchedule = readyToSchedule > 0;
  // A refusal is dropped once the refreshed page shows it no longer holds. A
  // failure left the page as it was, so it always stays.
  const purchaseRefusal =
    canBuy && purchaseState.status !== "failed"
      ? null
      : describePurchaseRefusal(purchaseState);
  const scheduleRefusal =
    canSchedule && scheduleState.status === "no_rest_day_ready"
      ? null
      : describeScheduleRefusal(scheduleState);

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-4 rounded-xl border bg-card p-5",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted text-rest-day"
        >
          <MoonIcon className="size-5" />
        </span>
        <div className="flex flex-1 flex-col gap-0.5">
          <h2 id={titleId} className="font-semibold">
            Dia de descanso
          </h2>
          <XpAmount value={priceXp} className="text-sm" />
        </div>
        <p className="font-semibold tabular-nums">
          {inStock} de {stockLimit}
          <span className="block font-normal text-muted-foreground text-xs">
            no estoque
          </span>
        </p>
      </div>

      <p className="text-muted-foreground text-sm">
        Agende para hoje ou depois e a sequência continua. Se estudar no dia,
        ele volta para o estoque. No máximo 1 a cada 7 dias.
      </p>

      {scheduled.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm">
          {scheduled.map((day) => (
            <li key={day}>
              <span className="text-muted-foreground">Agendado: </span>
              {formatLongDay(day)}
            </li>
          ))}
        </ul>
      ) : null}

      {purchaseRefusal ? (
        <p role="alert" className="text-destructive text-sm">
          {purchaseRefusal}
        </p>
      ) : null}
      {scheduleRefusal ? (
        <p role="alert" className="text-destructive text-sm">
          {scheduleRefusal}
        </p>
      ) : null}

      <div className="mt-auto flex flex-col gap-3">
        <form action={scheduleFormAction} className="flex flex-col gap-1.5">
          <label htmlFor={dayId} className="text-muted-foreground text-xs">
            Dia do descanso
          </label>
          <div className="flex gap-2">
            <input
              id={dayId}
              name="day"
              type="date"
              required
              min={today}
              defaultValue={today}
              disabled={!canSchedule}
              className="h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm [color-scheme:dark] disabled:opacity-50"
            />
            <Button
              type="submit"
              size="lg"
              variant="outline"
              className="h-11"
              disabled={!canSchedule || isScheduling}
            >
              Agendar
            </Button>
          </div>
        </form>
        <form action={buyFormAction} className="flex">
          <Button
            type="submit"
            size="lg"
            className="h-11 flex-1"
            disabled={!canBuy || isBuying}
            aria-label={isFull ? undefined : "Comprar dia de descanso"}
          >
            {isFull ? "Estoque cheio" : "Comprar"}
          </Button>
        </form>
      </div>
    </section>
  );
}
