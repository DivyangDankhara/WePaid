import { cn } from "cn";

/**
 * The khata cover: the one bold surface in the app, a jamun panel ruled like an account book's page.
 * Home and Your spending open on it with the month's total; everything else on those screens stays
 * on plain cards. Text on it uses the cover's own ink (`--cover-foreground` / `--cover-muted`), and
 * keyboard focus turns white so it stays visible on the jamun (see `.khata-cover` in globals.css).
 */
export function KhataCover({
  top,
  title,
  amount,
  line,
  stats,
  children,
  className,
}: {
  /** Above the amount: the month stepper. */
  top?: React.ReactNode;
  /** Screen-reader text that names the amount ("Household spending in December 2026"). */
  title: string;
  amount: React.ReactNode;
  /** Under the amount: how it compares. */
  line?: React.ReactNode;
  /** Small figures along the bottom edge. */
  stats?: { label: string; value: React.ReactNode; hint?: React.ReactNode }[];
  /** Anything else that belongs on the cover (a budget meter). */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("khata-cover flex flex-col gap-4 rounded-[20px] py-5 pr-5 pl-10 sm:py-7 sm:pr-8 sm:pl-12", className)}>
      <div>
        {/* Mukta's tall ascent makes the big total's text box reach up over the stepper: keep the
            stepper on top so its links stay clickable. */}
        <div className="relative z-10">{top}</div>
        <h1 className="tnum mt-1 text-5xl leading-none font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-6xl">
          <span className="sr-only">{title}: </span>
          {amount}
        </h1>
        {line ? <p className="mt-2 text-sm text-cover-muted">{line}</p> : null}
      </div>
      {children}
      {stats?.length ? (
        <dl className="flex flex-wrap gap-x-8 gap-y-3 border-t border-white/15 pt-4">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="text-xs text-cover-muted">{s.label}</dt>
              <dd className="tnum text-lg leading-tight font-bold">{s.value}</dd>
              {s.hint ? <dd className="text-xs text-cover-muted">{s.hint}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}

/** Previous/next links for the cover's month stepper, in the cover's own colours. */
export const coverStepClass =
  "inline-flex size-8 items-center justify-center rounded-full text-cover-muted transition-colors hover:bg-white/12 hover:text-cover-foreground touch:size-11";
