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
      className={cn("flex flex-col gap-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10", className)}
    >
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div data-slot="stat-value" className="text-2xl font-semibold tracking-tight">
        {value}
      </div>
      {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}
