"use client";

import { cn } from "cn";
import { LockIcon, LockOpenIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { type ReactNode, useActionState } from "react";
import { ProgressBar } from "@/components/progress-bar/progress-bar";
import { RewardIcon } from "@/components/reward-icon/reward-icon";
import { Button } from "@/components/ui/button";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatXp } from "@/lib/format-xp";

import type {
  IReward,
  TRewardPurchaseAction,
  TRewardPurchaseState,
} from "./reward.types";

export interface IRewardCardProps {
  reward: IReward;
  xpBalance: number;
  /** Where the Reward is edited. Without it the card has no edit link. */
  editHref?: string;
  /** Buys the Reward. Without it the button does nothing, as in samples. */
  buyAction?: TRewardPurchaseAction;
  className?: string;
}

const INITIAL_STATE: TRewardPurchaseState = { status: "idle" };

/** Why the server refused a Purchase the card allowed. */
function describeRefusal(state: TRewardPurchaseState): string | null {
  switch (state.status) {
    case "locked":
      return "Esta recompensa ficou bloqueada. Veja o bloqueio acima.";
    case "insufficient_xp":
      return `Saldo insuficiente agora: faltam ${formatXp(state.missingXp)} XP.`;
    case "reward_not_found":
      return "Esta recompensa não está mais na loja.";
    case "failed":
      return "Não foi possível comprar. Tente de novo.";
    default:
      return null;
  }
}

async function noPurchase(): Promise<TRewardPurchaseState> {
  return INITIAL_STATE;
}

export function RewardCard({
  reward,
  xpBalance,
  editHref,
  buyAction,
  className,
}: IRewardCardProps) {
  const [state, formAction, isPending] = useActionState(
    async (
      previous: TRewardPurchaseState,
      formData: FormData,
    ): Promise<TRewardPurchaseState> => {
      try {
        return await (buyAction ?? noPurchase)(previous, formData);
      } catch (error) {
        // A signed-out Learner is redirected to sign in: let Next.js do it.
        unstable_rethrow(error);
        return { status: "failed" };
      }
    },
    INITIAL_STATE,
  );
  const missingXp = Math.max(reward.priceXp - xpBalance, 0);
  const isLocked = reward.locks.some((lock) => !lock.isMet);
  const canBuy = missingXp === 0 && !isLocked;
  // Once the page refreshes, a refusal the card itself now explains, or one
  // that no longer holds, is no longer worth showing.
  const refusal = canBuy ? null : describeRefusal(state);

  return (
    <article
      className={cn(
        "flex flex-col gap-4 rounded-xl border bg-card p-4",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <RewardIcon icon={reward.icon} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="font-semibold leading-snug">{reward.name}</h3>
          <XpAmount value={reward.priceXp} className="text-sm" />
        </div>
        {editHref ? (
          <Link
            href={editHref}
            aria-label={`Editar ${reward.name}`}
            className="-m-1.5 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <PencilIcon aria-hidden="true" className="size-4" />
          </Link>
        ) : null}
      </div>

      {missingXp > 0 ? (
        <div className="flex flex-col gap-1.5">
          <ProgressBar
            tone="xp"
            value={xpBalance / reward.priceXp}
            label={`Saldo para ${reward.name}`}
          />
          <p className="text-muted-foreground text-xs tabular-nums">
            Faltam {formatXp(missingXp)} XP
          </p>
        </div>
      ) : null}

      {reward.locks.length > 0 ? (
        <ul className="flex flex-col gap-1 text-xs">
          {reward.locks.map((lock) => (
            <li
              key={lock.label}
              className={cn(
                "flex items-center gap-1.5",
                lock.isMet ? "text-muted-foreground" : "text-foreground",
              )}
            >
              {lock.isMet ? (
                <LockOpenIcon aria-hidden="true" className="size-3.5" />
              ) : (
                <LockIcon aria-hidden="true" className="size-3.5" />
              )}
              <span>{lock.label}</span>
              <span className="sr-only">
                {lock.isMet ? "(cumprido)" : "(pendente)"}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {refusal ? (
        <p role="alert" className="text-destructive text-sm">
          {refusal}
        </p>
      ) : null}

      <PurchaseForm action={buyAction ? formAction : undefined}>
        <Button
          type="submit"
          size="lg"
          variant={canBuy ? "default" : "outline"}
          disabled={!canBuy || isPending}
          aria-label={
            isLocked
              ? `Comprar ${reward.name} (bloqueado)`
              : `Comprar ${reward.name}`
          }
          className="mt-auto h-11 w-full"
        >
          {isLocked ? (
            <>
              <LockIcon aria-hidden="true" />
              Bloqueado
            </>
          ) : (
            "Comprar"
          )}
        </Button>
      </PurchaseForm>
    </article>
  );
}

/** A form around the buy button, only when there is an action to call. */
function PurchaseForm({
  action,
  children,
}: {
  action: ((formData: FormData) => void) | undefined;
  children: ReactNode;
}) {
  if (action === undefined) return children;
  return (
    <form action={action} className="mt-auto flex">
      {children}
    </form>
  );
}
