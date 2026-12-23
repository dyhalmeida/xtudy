import { cn } from "cn";
import { LockIcon, LockOpenIcon } from "lucide-react";
import { ProgressBar } from "@/components/progress-bar/progress-bar";
import { RewardIcon } from "@/components/reward-icon/reward-icon";
import { Button } from "@/components/ui/button";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatXp } from "@/lib/format-xp";

import type { IReward } from "./reward.types";

export interface IRewardCardProps {
  reward: IReward;
  xpBalance: number;
  className?: string;
}

export function RewardCard({ reward, xpBalance, className }: IRewardCardProps) {
  const missingXp = Math.max(reward.priceXp - xpBalance, 0);
  const isLocked = reward.locks.some((lock) => !lock.isMet);
  const canBuy = missingXp === 0 && !isLocked;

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

      <Button
        size="lg"
        variant={canBuy ? "default" : "outline"}
        disabled={!canBuy}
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
    </article>
  );
}
