"use client";

import { cn } from "cn";
import {
  type KeyboardEvent,
  memo,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { addDays, formatLongDay } from "@/lib/calendar-day";

import { buildConsistencyWeeks } from "./build-consistency-weeks";
import { consistencyLevel } from "./consistency-level";
import type {
  IConsistencyDay,
  TConsistencyCell,
} from "./consistency-panel.types";
import {
  describeConsistencyDay,
  describeDayValue,
} from "./describe-consistency-day";

export interface IConsistencyPanelProps {
  days: IConsistencyDay[];
  /** `YYYY-MM-DD` in the Learner's time zone. */
  today: string;
  /** How many weeks to show, ending with the current one. */
  weeks: number;
  label?: string;
  className?: string;
}

const LEVEL_CLASS = [
  "bg-consistency-0",
  "bg-consistency-1",
  "bg-consistency-2",
  "bg-consistency-3",
  "bg-consistency-4",
] as const;

const REST_DAY_CLASS = "bg-rest-day-hatch ring-1 ring-rest-day ring-inset";

/** Only every other weekday is printed, to keep the column narrow. */
const WEEKDAY_LABELS = [
  { key: "dom", text: "" },
  { key: "seg", text: "seg" },
  { key: "ter", text: "" },
  { key: "qua", text: "qua" },
  { key: "qui", text: "" },
  { key: "sex", text: "sex" },
  { key: "sab", text: "" },
];

/** Arrow keys move a day up or down, and a week left or right. */
const KEY_STEP: Record<string, number> = {
  ArrowUp: -1,
  ArrowDown: 1,
  ArrowLeft: -7,
  ArrowRight: 7,
};

export function ConsistencyPanel({
  days,
  today,
  weeks,
  label = "Constância",
  className,
}: IConsistencyPanelProps) {
  const { weekColumns, cells } = useMemo(() => {
    const weekColumns = buildConsistencyWeeks(days, today, weeks);
    const cells = new Map<string, TConsistencyCell>();
    for (const week of weekColumns) {
      for (const { cell } of week.slots) {
        if (cell) cells.set(cell.date, cell);
      }
    }
    return { weekColumns, cells };
  }, [days, today, weeks]);

  const [activeDate, setActiveDate] = useState(today);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const scroller = useRef<HTMLDivElement>(null);
  const helpId = useId();

  // When the weeks do not fit, start scrolled to the most recent ones.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, []);

  const shownDate = hoveredDate ?? activeDate;
  const shown = cells.get(shownDate) ?? cells.get(today);

  const handleKeyDown = useCallback((event: KeyboardEvent, date: string) => {
    const step = KEY_STEP[event.key];
    if (step === undefined) return;

    event.preventDefault();
    const target = addDays(date, step);
    const button = buttons.current.get(target);
    if (!button) return;

    setActiveDate(target);
    setHoveredDate(null);
    button.focus();
  }, []);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div ref={scroller} className="overflow-x-auto pb-1">
        <div
          className="grid w-full grid-cols-[auto_1fr] gap-x-2 gap-y-1"
          // At least one 0.625rem cell and a 3px gap per week, plus the weekday
          // column, so the sticky weekday labels have room to stick.
          style={{ minWidth: `calc(${weeks} * (0.625rem + 3px) + 2.5rem)` }}
        >
          <span aria-hidden="true" />
          <div
            aria-hidden="true"
            className="grid gap-[3px] text-[0.6875rem] text-muted-foreground"
            style={{
              gridTemplateColumns: `repeat(${weeks}, minmax(0.625rem, 1fr))`,
            }}
          >
            {weekColumns.map((week) => (
              <span key={week.start} className="whitespace-nowrap">
                {week.monthLabel}
              </span>
            ))}
          </div>

          <div
            aria-hidden="true"
            className="sticky left-0 z-10 grid grid-rows-7 gap-[3px] bg-card pr-1 text-[0.6875rem] text-muted-foreground"
          >
            {WEEKDAY_LABELS.map((weekday) => (
              <span
                key={weekday.key}
                className="flex items-center leading-none"
              >
                {weekday.text}
              </span>
            ))}
          </div>

          {/* biome-ignore lint/a11y/useSemanticElements: a calendar of days is not a form, so a fieldset would mislead */}
          <div
            role="group"
            aria-label={label}
            aria-describedby={helpId}
            className="grid grid-flow-col grid-rows-7 gap-[3px]"
            style={{
              gridTemplateColumns: `repeat(${weeks}, minmax(0.625rem, 1fr))`,
            }}
          >
            {weekColumns.flatMap((week) =>
              week.slots.map(({ date, cell }) =>
                cell ? (
                  <DayButton
                    key={cell.date}
                    cell={cell}
                    isActive={cell.date === activeDate}
                    buttons={buttons}
                    onActivate={setActiveDate}
                    onHover={setHoveredDate}
                    onKeyDown={handleKeyDown}
                  />
                ) : (
                  <span
                    key={date}
                    aria-hidden="true"
                    className="aspect-square w-full"
                  />
                ),
              ),
            )}
          </div>
        </div>
      </div>

      <p id={helpId} className="sr-only">
        Use as setas para mudar de dia.
      </p>

      <p
        data-testid="consistency-readout"
        className="min-h-5 text-sm tabular-nums"
      >
        {shown ? (
          <>
            <span className="text-muted-foreground">
              {formatLongDay(shown.date)}
              {shown.isToday ? " (hoje)" : null} ·{" "}
            </span>
            <span className="font-medium">{describeDayValue(shown)}</span>
          </>
        ) : null}
      </p>

      <ConsistencyLegend />
    </div>
  );
}

interface IDayButtonProps {
  cell: TConsistencyCell;
  isActive: boolean;
  /** Where each day's button registers itself, so the arrow keys can focus it. */
  buttons: RefObject<Map<string, HTMLButtonElement>>;
  onActivate: (date: string) => void;
  onHover: (date: string | null) => void;
  onKeyDown: (event: KeyboardEvent, date: string) => void;
}

/**
 * Memoized because a year holds about 370 of these: moving the pointer or the
 * focus must only render the days that changed. Keep every prop stable.
 */
const DayButton = memo(function DayButton({
  cell,
  isActive,
  buttons,
  onActivate,
  onHover,
  onKeyDown,
}: IDayButtonProps) {
  return (
    <button
      ref={(element) => {
        if (element) buttons.current.set(cell.date, element);
        else buttons.current.delete(cell.date);
      }}
      type="button"
      tabIndex={isActive ? 0 : -1}
      aria-label={describeConsistencyDay(cell)}
      {...dayDataAttributes(cell)}
      className={cn(
        "aspect-square w-full rounded-[3px] outline-none transition-[filter] hover:brightness-125 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1",
        cell.isStudyDay || !cell.isRestDay
          ? LEVEL_CLASS[consistencyLevel(cell)]
          : REST_DAY_CLASS,
        cell.isFuture ? "opacity-70" : null,
        cell.isToday ? "outline-1 outline-foreground outline-offset-1" : null,
      )}
      onClick={() => onActivate(cell.date)}
      onFocus={() => onActivate(cell.date)}
      onPointerEnter={() => onHover(cell.date)}
      onPointerLeave={() => onHover(null)}
      onKeyDown={(event) => onKeyDown(event, cell.date)}
    />
  );
});

function ConsistencyLegend() {
  return (
    <ul
      aria-label="Legenda"
      className="flex flex-wrap gap-x-3 gap-y-1.5 text-muted-foreground text-xs"
    >
      <LegendItem swatchClass={LEVEL_CLASS[0]} text="Sem estudo" />
      <LegendItem swatchClass={LEVEL_CLASS[1]} text="até 30 min" />
      <LegendItem swatchClass={LEVEL_CLASS[2]} text="30 a 60 min" />
      <LegendItem swatchClass={LEVEL_CLASS[3]} text="1h a 2h" />
      <LegendItem swatchClass={LEVEL_CLASS[4]} text="mais de 2h" />
      <LegendItem swatchClass={REST_DAY_CLASS} text="Dia de descanso" />
    </ul>
  );
}

function LegendItem({
  swatchClass,
  text,
}: {
  swatchClass: string;
  text: string;
}) {
  return (
    <li className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn("size-3 shrink-0 rounded-[3px]", swatchClass)}
      />
      {text}
    </li>
  );
}

function dayDataAttributes(cell: TConsistencyCell) {
  if (cell.isRestDay && !cell.isStudyDay) return { "data-rest-day": "" };
  return { "data-level": String(consistencyLevel(cell)) };
}
