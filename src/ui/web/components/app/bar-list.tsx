import Link from "next/link";
import { cn } from "cn";

export type BarRow = {
  key: string;
  label: React.ReactNode;
  /** Shown after the label and never truncated with it (e.g. "left" for a former member). */
  badge?: React.ReactNode;
  leading?: React.ReactNode;
  value: React.ReactNode;
  /** 0..1 relative to the longest bar */
  ratio: number;
  hint?: React.ReactNode;
  href?: string;
  color?: string;
};

/**
 * Horizontal CSS bars — no chart library needed for a ranked list. Bars are the single data
 * hue (brand); a person's identity colour belongs to their avatar in `leading`, never the bar,
 * or one member's orange reads as "the data colour".
 */
export function BarList({ rows, className }: { rows: BarRow[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-2.5", className)}>
      {rows.map((r) => {
        const inner = (
          <>
            <div className="flex items-center gap-2.5">
              {r.leading}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <div className="truncate text-sm font-medium" title={typeof r.label === "string" ? r.label : undefined}>
                      {r.label}
                    </div>
                    {r.badge ? <span className="shrink-0">{r.badge}</span> : null}
                  </div>
                  <div className="tnum shrink-0 text-sm font-semibold">{r.value}</div>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    data-slot="bar-fill"
                    className="h-full rounded-full bg-brand transition-[width] duration-500"
                    // Nothing draws no bar (not a 2% stub); anything above nothing is at least visible.
                    style={{ width: `${r.ratio > 0 ? Math.max(2, Math.round(r.ratio * 100)) : 0}%`, backgroundColor: r.color }}
                  />
                </div>
                {r.hint ? <div className="mt-1 text-xs text-muted-foreground">{r.hint}</div> : null}
              </div>
            </div>
          </>
        );
        return (
          <li key={r.key}>
            {r.href ? (
              <Link href={r.href} className="-mx-2 block rounded-lg px-2 py-1 hover:bg-muted/60">
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}
