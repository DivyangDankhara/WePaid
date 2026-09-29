import { cn } from "cn";
import type { BudgetStatus } from "@wepaid/core/domain/budget";

/**
 * A budget meter: the fill carries severity (brand → watch → over), the track is a
 * lighter step of the same hue so the state reads across the whole bar.
 */
export function BudgetMeter({ status, className, size = "md" }: { status: BudgetStatus; className?: string; size?: "sm" | "md" }) {
  const pct = Math.min(100, Math.round(status.ratio * 100));
  const tone =
    status.pace === "over"
      ? { fill: "bg-negative", track: "bg-negative/15" }
      : status.pace === "watch"
        ? { fill: "bg-[oklch(0.75_0.16_80)]", track: "bg-[oklch(0.75_0.16_80)]/15" }
        : { fill: "bg-brand", track: "bg-brand-soft" };
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={status.budget}
      aria-valuenow={Math.min(status.spent, status.budget)}
      aria-label={`${pct}% of budget used`}
      className={cn("relative w-full overflow-hidden rounded-full", size === "sm" ? "h-1.5" : "h-2.5", tone.track, className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500", tone.fill)} style={{ width: `${pct}%` }} />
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

export function paceLabel(status: BudgetStatus) {
  if (status.pace === "over") return "Over budget";
  if (status.pace === "watch") return "Trending over";
  return "On track";
}
