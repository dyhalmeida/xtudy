import { cn } from "cn";
import { FlameIcon, MoonIcon, TrophyIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface IStreakSummaryProps {
  currentStreak: number;
  bestStreak: number;
  restDaysInStock: number;
  restDayStockLimit: number;
  className?: string;
}

export function StreakSummary({
  currentStreak,
  bestStreak,
  restDaysInStock,
  restDayStockLimit,
  className,
}: IStreakSummaryProps) {
  return (
    <dl className={cn("grid grid-cols-3 gap-2", className)}>
      <Stat
        icon={<FlameIcon className="size-4" />}
        term="Sequência"
        value={days(currentStreak)}
      />
      <Stat
        icon={<TrophyIcon className="size-4" />}
        term="Recorde"
        value={days(bestStreak)}
      />
      <Stat
        icon={<MoonIcon className="size-4" />}
        term="Descanso"
        value={`${restDaysInStock} de ${restDayStockLimit}`}
      />
    </dl>
  );
}

function Stat({
  icon,
  term,
  value,
}: {
  icon: ReactNode;
  term: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-muted-foreground text-xs">
        <span aria-hidden="true" className="text-accent-foreground">
          {icon}
        </span>
        {term}
      </dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function days(count: number): string {
  return count === 1 ? "1 dia" : `${count} dias`;
}
