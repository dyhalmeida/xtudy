import { cn } from "cn";
import { useId } from "react";
import { CareerLevelsDialog } from "@/components/career-levels-dialog/career-levels-dialog";
import { ProgressBar } from "@/components/progress-bar/progress-bar";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatXp } from "@/lib/format-xp";

import type { ICareerLevel } from "./career-level.types";
import { careerLevelProgress } from "./career-level-progress";

export interface ICareerLevelCardProps {
  levels: ICareerLevel[];
  totalXp: number;
  className?: string;
}

export function CareerLevelCard({
  levels,
  totalXp,
  className,
}: ICareerLevelCardProps) {
  const headingId = useId();
  const { current, next, xpToNext, ratio } = careerLevelProgress(
    levels,
    totalXp,
  );

  return (
    <section
      aria-labelledby={headingId}
      className={cn("flex flex-col gap-3", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
            Nível
          </p>
          <h2
            id={headingId}
            className="font-heading font-semibold text-2xl tracking-tight"
          >
            {current.name}
          </h2>
        </div>
        <XpAmount value={totalXp} className="pt-5 text-sm" />
      </div>

      <ProgressBar
        value={ratio}
        tone="xp"
        label={next ? `XP até ${next.name}` : "Nível máximo"}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground">
          {next
            ? `Faltam ${formatXp(xpToNext)} XP para ${next.name}`
            : "Nível máximo alcançado"}
        </p>
        <CareerLevelsDialog levels={levels} totalXp={totalXp} />
      </div>
    </section>
  );
}
