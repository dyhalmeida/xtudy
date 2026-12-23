"use client";

import { cn } from "cn";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import type { ICareerLevel } from "@/components/career-level-card/career-level.types";
import { careerLevelProgress } from "@/components/career-level-card/career-level-progress";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatStudyTime } from "@/lib/format-study-time";
import { formatXp } from "@/lib/format-xp";

export interface ICareerLevelsDialogProps {
  levels: ICareerLevel[];
  totalXp: number;
}

type TLevelStatus = "reached" | "current" | "next" | "ahead";

export function CareerLevelsDialog({
  levels,
  totalXp,
}: ICareerLevelsDialogProps) {
  const { current, next, xpToNext } = careerLevelProgress(levels, totalXp);

  function statusOf(level: ICareerLevel): TLevelStatus {
    if (level === current) return "current";
    if (level === next) return "next";
    return level.minXp <= totalXp ? "reached" : "ahead";
  }

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="link"
            className="h-auto px-0 text-accent-foreground"
          />
        }
      >
        Ver níveis
        <ChevronRightIcon aria-hidden="true" />
      </DialogTrigger>
      <DialogContent className="dark flex max-h-[min(90svh,48rem)] flex-col gap-4 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-5 pt-5 pb-4">
          <DialogTitle className="text-lg">Níveis</DialogTitle>
          <DialogDescription>
            Cada minuto de vídeo vale 1 XP, e o seu XP total define o nível.
            Compras na Loja nunca tiram você de um nível.
          </DialogDescription>
        </DialogHeader>

        <ol className="flex flex-col gap-1 overflow-y-auto px-3 pb-4">
          {levels.map((level, index) => {
            const status = statusOf(level);
            const opensTrack = levels[index - 1]?.track !== level.track;

            return (
              <li
                key={level.name}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-2 py-2.5",
                  status === "current" ? "bg-accent ring-1 ring-primary" : null,
                  opensTrack && index > 0 ? "mt-3" : null,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full border font-semibold text-sm tabular-nums",
                    status === "reached" || status === "current"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input text-muted-foreground",
                  )}
                >
                  {status === "reached" ? (
                    <CheckIcon className="size-4" />
                  ) : (
                    index + 1
                  )}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="font-medium">
                    {level.name}
                    <span className="sr-only">, {level.track}</span>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {opensTrack ? `${level.track} · ` : null}
                    {level.minXp === 0
                      ? "ponto de partida"
                      : `≈ ${formatStudyTime(Math.round(level.minXp / 60) * 60)} de aula`}
                  </p>
                  <LevelStatus status={status} xpToNext={xpToNext} />
                </div>
                <XpAmount value={level.minXp} className="text-sm" />
              </li>
            );
          })}
        </ol>
      </DialogContent>
    </Dialog>
  );
}

function LevelStatus({
  status,
  xpToNext,
}: {
  status: TLevelStatus;
  xpToNext: number;
}) {
  if (status === "reached") {
    return <p className="text-muted-foreground text-xs">Alcançado</p>;
  }
  if (status === "current") {
    return (
      <p className="font-medium text-accent-foreground text-xs">
        Você está aqui
      </p>
    );
  }
  if (status === "next") {
    return <p className="text-xs">Próximo · faltam {formatXp(xpToNext)} XP</p>;
  }
  return null;
}
