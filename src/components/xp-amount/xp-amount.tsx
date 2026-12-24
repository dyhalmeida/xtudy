import { cn } from "cn";

import { formatXp } from "@/lib/format-xp";

export interface IXpAmountProps {
  value: number;
  className?: string;
}

/** An amount of XP, the one place where amber appears. */
export function XpAmount({ value, className }: IXpAmountProps) {
  return (
    <span className={cn("font-semibold text-xp tabular-nums", className)}>
      {formatXp(value)} XP
    </span>
  );
}
