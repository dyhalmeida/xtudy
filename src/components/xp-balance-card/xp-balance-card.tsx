import { cn } from "cn";
import { useId } from "react";

import { formatXp } from "@/lib/format-xp";

export interface IXpBalanceCardProps {
  xpBalance: number;
  totalXp: number;
  careerLevelName: string;
  className?: string;
}

export function XpBalanceCard({
  xpBalance,
  totalXp,
  careerLevelName,
  className,
}: IXpBalanceCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-5",
        className,
      )}
    >
      <h2
        id={titleId}
        className="font-medium text-muted-foreground text-xs uppercase tracking-wider"
      >
        Saldo
      </h2>
      <p className="font-heading font-semibold text-5xl text-xp tabular-nums tracking-tight">
        {formatXp(xpBalance)}
        <span className="ml-1.5 text-2xl">XP</span>
      </p>
      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">XP total</dt>
          <dd className="font-medium tabular-nums">{formatXp(totalXp)}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Gasto</dt>
          <dd className="font-medium tabular-nums">
            {formatXp(totalXp - xpBalance)}
          </dd>
        </div>
      </dl>
      <p className="text-muted-foreground text-sm">
        Comprar nunca muda o seu nível: você continua {careerLevelName}.
      </p>
    </section>
  );
}
