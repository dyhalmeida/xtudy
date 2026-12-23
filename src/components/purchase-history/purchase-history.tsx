import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatShortDay } from "@/lib/calendar-day";

import type { IPurchase } from "./purchase.types";

export interface IPurchaseHistoryProps {
  purchases: IPurchase[];
  /** `YYYY-MM-DD`. A Purchase can only be cancelled on the day it was made. */
  today: string;
  /** Cancels the Purchase whose id comes in the form's `purchaseId`. */
  cancelAction?: (formData: FormData) => void | Promise<void>;
}

export function PurchaseHistory({
  purchases,
  today,
  cancelAction,
}: IPurchaseHistoryProps) {
  if (purchases.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">Nenhuma compra ainda.</p>
    );
  }

  return (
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
            aria-label={`Cancelar compra de ${purchase.itemName}`}
          >
            Cancelar
          </Button>
        );

        return (
          <li key={purchase.id} className="flex items-center gap-3 px-4 py-3">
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
              <form action={cancelAction}>
                <input type="hidden" name="purchaseId" value={purchase.id} />
                {cancelButton}
              </form>
            ) : null}
            {canCancel && !cancelAction ? cancelButton : null}
          </li>
        );
      })}
    </ul>
  );
}
