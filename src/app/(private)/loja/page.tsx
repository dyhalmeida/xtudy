import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NoticeBanner } from "@/app/(private)/jornadas/_components/notice-banner";
import { firstParam } from "@/app/(private)/jornadas/_components/notices";
import { careerLevelProgress } from "@/components/career-level-card/career-level-progress";
import { PurchaseHistory } from "@/components/purchase-history/purchase-history";
import { RestDayCard } from "@/components/rest-day-card/rest-day-card";
import { RewardCard } from "@/components/reward-card/reward-card";
import { buttonVariants } from "@/components/ui/button";
import { XpBalanceCard } from "@/components/xp-balance-card/xp-balance-card";
import { CAREER_LEVELS } from "@/lib/career-levels";
import { requireSignedIn } from "@/server/auth/session";

import { readLearnerXp } from "../learner-xp";
import { describeRewardLock } from "./_components/describe-reward-lock";
import { describeStoreNotice } from "./_components/notices";
import {
  cancelPurchaseFromStore,
  purchaseRestDayFromStore,
  purchaseRewardFromStore,
  scheduleRestDayFromStore,
} from "./actions";

export const metadata: Metadata = { title: "Loja · Xtudy" };

export default function StorePage({ searchParams }: PageProps<"/loja">) {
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

      <Suspense fallback={<p className="text-muted-foreground">Carregando…</p>}>
        <LearnerStore searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LearnerStore({
  searchParams,
}: Pick<PageProps<"/loja">, "searchParams">) {
  const [query, { learner, application }] = await Promise.all([
    searchParams,
    requireSignedIn(),
  ]);
  // The XP the app shell shows too, read once per request, so both agree.
  const [store, { totalXp, xpBalance }] = await Promise.all([
    application.readStore(learner, new Date()),
    readLearnerXp(),
  ]);
  const careerLevel = careerLevelProgress(CAREER_LEVELS, totalXp).current;

  return (
    <>
      <NoticeBanner notice={describeStoreNotice(firstParam(query.aviso))} />
      <div className="grid gap-4 md:grid-cols-2">
        <XpBalanceCard
          xpBalance={xpBalance}
          totalXp={totalXp}
          careerLevelName={careerLevel.name}
        />
        <RestDayCard
          priceXp={store.restDays.priceXp}
          inStock={store.restDays.inStock}
          stockLimit={store.restDays.stockLimit}
          scheduled={store.restDays.scheduledDays}
          readyToSchedule={store.restDays.readyToSchedule}
          xpBalance={xpBalance}
          today={store.today}
          buyAction={purchaseRestDayFromStore}
          scheduleAction={scheduleRestDayFromStore}
        />
      </div>

      <section aria-labelledby="rewards-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="rewards-title" className="font-semibold text-xl">
            Recompensas
          </h2>
          <Link
            href="/loja/recompensas/nova"
            className={buttonVariants({
              variant: "outline",
              size: "lg",
              className: "h-11",
            })}
          >
            <PlusIcon aria-hidden="true" />
            Criar recompensa
          </Link>
        </div>
        {store.rewards.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
            Nenhuma recompensa na loja.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {store.rewards.map((reward) => (
              <li key={reward.id} className="flex">
                <RewardCard
                  reward={{
                    name: reward.name,
                    icon: reward.icon,
                    priceXp: reward.priceXp,
                    locks: reward.locks.map((lock) => describeRewardLock(lock)),
                  }}
                  xpBalance={xpBalance}
                  editHref={`/loja/recompensas/${reward.id}`}
                  buyAction={purchaseRewardFromStore.bind(null, reward.id)}
                  className="flex-1"
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-title" className="flex flex-col gap-4">
        <h2 id="history-title" className="font-semibold text-xl">
          Histórico de compras
        </h2>
        <PurchaseHistory
          today={store.today}
          cancelAction={cancelPurchaseFromStore}
          purchases={store.purchases.map((purchase) => ({
            id: purchase.id,
            itemName: purchase.itemName,
            pricePaidXp: purchase.pricePaidXp,
            purchasedOn: purchase.purchaseDay,
            isCancelled: purchase.cancelledAt !== null,
          }))}
        />
      </section>
    </>
  );
}
