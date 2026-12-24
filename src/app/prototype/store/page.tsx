import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";

import { PurchaseHistory } from "@/components/purchase-history/purchase-history";
import { RestDayCard } from "@/components/rest-day-card/rest-day-card";
import { RewardCard } from "@/components/reward-card/reward-card";
import { Button } from "@/components/ui/button";
import { XpBalanceCard } from "@/components/xp-balance-card/xp-balance-card";

import {
  CURRENT_CAREER_LEVEL,
  PURCHASES,
  REST_DAY_PRICE_XP,
  REST_DAY_STOCK_LIMIT,
  REST_DAYS_IN_STOCK,
  REST_DAYS_SCHEDULED,
  REWARDS,
  TODAY,
  TOTAL_XP,
  XP_BALANCE,
} from "../_data/sample-data";

export const metadata: Metadata = { title: "Loja" };

export default function StorePrototypePage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          Loja
        </h1>
        <p className="text-muted-foreground">
          Troque o seu saldo por recompensas da vida real e dias de descanso.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <XpBalanceCard
          xpBalance={XP_BALANCE}
          totalXp={TOTAL_XP}
          careerLevelName={CURRENT_CAREER_LEVEL}
        />
        <RestDayCard
          priceXp={REST_DAY_PRICE_XP}
          inStock={REST_DAYS_IN_STOCK}
          stockLimit={REST_DAY_STOCK_LIMIT}
          scheduled={REST_DAYS_SCHEDULED}
          xpBalance={XP_BALANCE}
        />
      </div>

      <section aria-labelledby="rewards-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="rewards-title" className="font-semibold text-xl">
            Recompensas
          </h2>
          <Button variant="outline" size="lg" className="h-11">
            <PlusIcon aria-hidden="true" />
            Criar recompensa
          </Button>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {REWARDS.map((reward) => (
            <li key={reward.name} className="flex">
              <RewardCard
                reward={reward}
                xpBalance={XP_BALANCE}
                className="flex-1"
              />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="history-title" className="flex flex-col gap-4">
        <h2 id="history-title" className="font-semibold text-xl">
          Histórico de compras
        </h2>
        <PurchaseHistory purchases={PURCHASES} today={TODAY} />
      </section>
    </>
  );
}
