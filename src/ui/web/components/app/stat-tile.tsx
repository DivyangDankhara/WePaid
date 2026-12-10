import { cn } from "cn";

export function StatTile({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="stat-tile"
      data-label={label}
      className={cn("@container flex min-w-0 flex-col gap-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10", className)}
    >
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      {/* Shrinks with the tile, so ₹1,00,00,000 or $100,000.00 fits a half-width tile at 360px; wraps as a last resort. */}
      <div data-slot="stat-value" className="text-[clamp(1rem,14cqi,1.5rem)] leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]">
        {value}
      </div>
      {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}
