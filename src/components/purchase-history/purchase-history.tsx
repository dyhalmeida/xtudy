import { Button } from "@/components/ui/button";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatShortDay } from "@/lib/calendar-day";

import type { IPurchase } from "./purchase.types";

export interface IPurchaseHistoryProps {
  purchases: IPurchase[];
  /** `YYYY-MM-DD`. A Purchase can only be cancelled on the day it was made. */
  today: string;
}

export function PurchaseHistory({ purchases, today }: IPurchaseHistoryProps) {
  if (purchases.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">Nenhuma compra ainda.</p>
    );
  }

  return (
    <ul className="divide-y rounded-xl border bg-card">
      {purchases.map((purchase) => (
        <li key={purchase.id} className="flex items-center gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="font-medium text-sm">{purchase.itemName}</p>
            <p className="text-muted-foreground text-xs">
              {purchase.purchasedOn === today
                ? "Hoje"
                : formatShortDay(purchase.purchasedOn)}
            </p>
          </div>
          <XpAmount value={purchase.pricePaidXp} className="text-sm" />
          {purchase.purchasedOn === today ? (
            <Button
              variant="outline"
              size="lg"
              className="h-11"
              aria-label={`Cancelar compra de ${purchase.itemName}`}
            >
              Cancelar
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
