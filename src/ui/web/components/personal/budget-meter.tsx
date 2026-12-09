import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "cn";
import type { BudgetStatus } from "@wepaid/core/domain/budget";
import { formatMoney } from "@wepaid/core/domain/money";

/**
 * A budget meter: the fill carries severity (positive → warning → negative), the track is a
 * lighter step of the same hue so the state reads across the whole bar. Colour is never the
 * only cue: `PaceLabel` beside it adds an icon and the state in words, and "over" is hatched.
 * (Not brand orange: that is the data hue, and it read as a warning next to the amber.)
 */
export function BudgetMeter({
  status,
  currency,
  label,
  className,
  size = "md",
  decorative = false,
}: {
  status: BudgetStatus;
  currency: string;
  /** What the meter is for, e.g. "Monthly budget" or "Food & dining budget". */
  label: string;
  className?: string;
  size?: "sm" | "md";
  /**
   * Inside a link whose text already says the amounts and the pace: hide the meter from
   * assistive tech, or its value is read a second time as part of the link's name.
   */
  decorative?: boolean;
}) {
  // The bar stops at full; what assistive tech hears does not: "over" is said in words.
  const pct = Math.min(100, Math.round(status.ratio * 100));
  const tone =
    status.pace === "over"
      ? {
          fill: "bg-negative bg-[repeating-linear-gradient(135deg,transparent_0_4px,color-mix(in_oklch,var(--background)_35%,transparent)_4px_6px)]",
          track: "bg-negative/15",
        }
      : status.pace === "watch"
        ? { fill: "bg-warning", track: "bg-warning/20" }
        : { fill: "bg-positive", track: "bg-positive/15" };
  return (
    <div
      {...(decorative ? { "aria-hidden": true } : { role: "meter" })}
      aria-valuemin={0}
      aria-valuemax={status.budget}
      aria-valuenow={status.spent}
      aria-label={label}
      aria-valuetext={meterText(status, currency)}
      className={cn("relative w-full overflow-hidden rounded-full", size === "sm" ? "h-1.5" : "h-2.5", tone.track, className)}
    >
      <div data-slot="bar-fill" className={cn("h-full rounded-full transition-[width] duration-500", tone.fill)} style={{ width: `${pct}%` }} />
      {/* today marker: where you "should" be if spending evenly */}
      {status.daysElapsed > 0 && status.daysElapsed < status.daysInMonth ? (
        <div
          aria-hidden
          className="absolute top-0 h-full w-px bg-foreground/40"
          style={{ left: `${Math.round((status.daysElapsed / status.daysInMonth) * 100)}%` }}
        />
      ) : null}
    </div>
  );
}

/** "₹1,500 of ₹1,000 (150%), over budget by ₹500": the meter's value in words, never capped. */
export function meterText(status: BudgetStatus, currency: string) {
  const money = (minor: number) => formatMoney(minor, currency);
  const base = `${money(status.spent)} of ${money(status.budget)} (${Math.round(status.ratio * 100)}%)`;
  if (status.remaining < 0) return `${base}, over budget by ${money(-status.remaining)}`;
  return `${base}, ${paceLabel(status).toLowerCase()}, ${money(status.remaining)} left`;
}

/** The pace in words with an icon, so "trending over" and "over" never rely on colour alone. */
export function PaceLabel({ status, className }: { status: BudgetStatus; className?: string }) {
  const Icon = status.pace === "over" ? CircleAlertIcon : status.pace === "watch" ? TriangleAlertIcon : null;
  return (
    <span className={cn("inline-flex items-center gap-1", status.pace === "over" && "font-medium text-negative", className)}>
      {Icon ? <Icon aria-hidden className="size-3.5 shrink-0" /> : null}
      {paceLabel(status)}
    </span>
  );
}

export function paceLabel(status: BudgetStatus) {
  if (status.pace === "over") return "Over budget";
  if (status.pace === "watch") return "Trending over";
  return "On track";
}
