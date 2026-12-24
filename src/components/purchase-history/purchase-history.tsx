"use client";

import { cn } from "cn";
import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatShortDay } from "@/lib/calendar-day";

import type {
  IPurchase,
  TPurchaseCancellationAction,
  TPurchaseCancellationState,
} from "./purchase.types";

export interface IPurchaseHistoryProps {
  purchases: IPurchase[];
  /** `YYYY-MM-DD`. A Purchase can only be cancelled on the day it was made. */
  today: string;
  /** Without it the cancel buttons do nothing, as in samples. */
  cancelAction?: TPurchaseCancellationAction;
}

const INITIAL_STATE: TPurchaseCancellationState = { status: "idle" };

const PROBLEM: Partial<Record<TPurchaseCancellationState["status"], string>> = {
  cancellation_closed:
    "O dia da compra acabou, então ela não pode mais ser cancelada.",
  already_cancelled: "Esta compra já tinha sido cancelada.",
  rest_day_used: "Este dia de descanso já foi usado.",
  purchase_not_found: "Esta compra não foi encontrada.",
  failed: "Não foi possível cancelar a compra. Tente de novo.",
};

async function noCancellation(): Promise<TPurchaseCancellationState> {
  return INITIAL_STATE;
}

export function PurchaseHistory({
  purchases,
  today,
  cancelAction,
}: IPurchaseHistoryProps) {
  // One state for the whole list: the row of a refused cancellation loses
  // its button once the page refreshes, but the reason stays on screen.
  const [state, formAction, isPending] = useActionState(
    async (
      previous: TPurchaseCancellationState,
      formData: FormData,
    ): Promise<TPurchaseCancellationState> => {
      try {
        return await (cancelAction ?? noCancellation)(previous, formData);
      } catch (error) {
        // A signed-out Learner is redirected to sign in: let Next.js do it.
        unstable_rethrow(error);
        return { status: "failed" };
      }
    },
    INITIAL_STATE,
  );
  const problem = PROBLEM[state.status];

  if (purchases.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">Nenhuma compra ainda.</p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {problem ? (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      ) : null}
      <ul className="divide-y rounded-xl border bg-card">
        {purchases.map((purchase) => {
          const isCancelled = purchase.isCancelled === true;
          const canCancel = !isCancelled && purchase.purchasedOn === today;
          const cancelButton = (
            <Button
              type="submit"
              variant="outline"
              size="lg"
              className="h-11"
              disabled={isPending}
              aria-label={`Cancelar compra de ${purchase.itemName}`}
            >
              Cancelar
            </Button>
          );

          return (
            // The history only grows: off-screen rows skip layout and paint.
            <li
              key={purchase.id}
              className="flex items-center gap-3 px-4 py-3 [contain-intrinsic-size:auto_4.25rem] [content-visibility:auto]"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p
                  className={cn(
                    "font-medium text-sm",
                    isCancelled && "text-muted-foreground",
                  )}
                >
                  {purchase.itemName}
                </p>
                <p className="text-muted-foreground text-xs">
                  {purchase.purchasedOn === today
                    ? "Hoje"
                    : formatShortDay(purchase.purchasedOn)}
                  {isCancelled ? " · Cancelada, valor devolvido" : null}
                </p>
              </div>
              <XpAmount
                value={purchase.pricePaidXp}
                className={cn(
                  "text-sm",
                  isCancelled && "text-muted-foreground line-through",
                )}
              />
              {canCancel && cancelAction ? (
                <form action={formAction}>
                  <input type="hidden" name="purchaseId" value={purchase.id} />
                  {cancelButton}
                </form>
              ) : null}
              {canCancel && !cancelAction ? cancelButton : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
