import { cn } from "cn";

export interface IProgressBarProps {
  /** From 0 to 1. */
  value: number;
  label: string;
  /** Violet for study progress, amber only when the bar measures XP. */
  tone?: "primary" | "xp";
  className?: string;
}

export function ProgressBar({
  value,
  label,
  tone = "primary",
  className,
}: IProgressBarProps) {
  const percent = Math.round(Math.min(Math.max(value, 0), 1) * 100);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-muted",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full",
          tone === "xp" ? "bg-xp" : "bg-primary",
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
