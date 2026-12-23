import { cn } from "cn";
import { MoonIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { formatLongDay } from "@/lib/calendar-day";

export interface IRestDayCardProps {
  priceXp: number;
  inStock: number;
  stockLimit: number;
  /** `YYYY-MM-DD` of Rest Days already scheduled. */
  scheduled: string[];
  xpBalance: number;
  className?: string;
}

export function RestDayCard({
  priceXp,
  inStock,
  stockLimit,
  scheduled,
  xpBalance,
  className,
}: IRestDayCardProps) {
  const titleId = useId();
  const isFull = inStock >= stockLimit;
  const canBuy = !isFull && xpBalance >= priceXp;

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-4 rounded-xl border bg-card p-5",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted text-rest-day"
        >
          <MoonIcon className="size-5" />
        </span>
        <div className="flex flex-1 flex-col gap-0.5">
          <h2 id={titleId} className="font-semibold">
            Dia de descanso
          </h2>
          <XpAmount value={priceXp} className="text-sm" />
        </div>
        <p className="font-semibold tabular-nums">
          {inStock} de {stockLimit}
          <span className="block font-normal text-muted-foreground text-xs">
            no estoque
          </span>
        </p>
      </div>

      <p className="text-muted-foreground text-sm">
        Agende para hoje ou depois e a sequência continua. Se estudar no dia,
        ele volta para o estoque. No máximo 1 a cada 7 dias.
      </p>

      {scheduled.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm">
          {scheduled.map((day) => (
            <li key={day}>
              <span className="text-muted-foreground">Agendado: </span>
              {formatLongDay(day)}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-2">
        <Button size="lg" className="h-11 flex-1" disabled={!canBuy}>
          {isFull ? "Estoque cheio" : "Comprar"}
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="h-11 flex-1"
          disabled={inStock === 0}
        >
          Agendar
        </Button>
      </div>
    </section>
  );
}
