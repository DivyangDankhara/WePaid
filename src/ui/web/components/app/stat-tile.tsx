import { cn } from "cn";

export function StatTile({
  label,
  value,
  hint,
  wideOnPhone = false,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  /**
   * The odd tile out of three on phones: full width, with label and value side by side, instead of
   * a half-empty full-width card.
   */
  wideOnPhone?: boolean;
  className?: string;
}) {
  return (
    <div
      data-slot="stat-tile"
      data-label={label}
      className={cn(
        "@container flex min-w-0 flex-col gap-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10",
        wideOnPhone && "max-sm:col-span-2 max-sm:flex-row max-sm:flex-wrap max-sm:items-baseline max-sm:justify-between max-sm:gap-x-3",
        className,
      )}
    >
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      {/* Shrinks with the tile, so ₹1,00,00,000 or $100,000.00 fits a half-width tile at 360px; wraps as a last resort. */}
      <div data-slot="stat-value" className="tnum text-[clamp(1rem,13cqi,1.25rem)] leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]">
        {value}
      </div>
      {hint ? <div className={cn("text-xs text-muted-foreground", wideOnPhone && "max-sm:basis-full")}>{hint}</div> : null}
    </div>
  );
}
