import { Fragment } from "react";
import { cn } from "cn";
import type { CurrencyAmount, CurrencyTotals } from "@wepaid/core/domain/balances";
import { formatMoney } from "@wepaid/core/domain/money";

/**
 * Balances arrive as one signed figure per currency (positive: they owe you).
 * Amounts in different currencies are never added together, so every figure
 * here is printed on its own line with its own currency.
 */

const tone = (minor: number) => (minor > 0 ? "text-positive" : "text-negative");

/**
 * A balance is meaningless without its direction, so the two are never
 * rendered apart: the sign picks the wording and the colour together.
 */
export function BalanceLabel({
  balances,
  name,
  className,
  size = "md",
}: {
  balances: CurrencyAmount[];
  /** Whose balance this is, for the "X owes you" wording. Omit for "owed to you". */
  name?: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const text = size === "sm" ? "text-xs" : "text-sm";
  if (balances.length === 0) return <span className={cn("text-muted-foreground", text, className)}>all settled</span>;

  if (balances.length === 1) {
    const [{ amountMinor, currency }] = balances;
    const theyOweYou = amountMinor > 0;
    return (
      <span className={cn("inline-flex flex-col", text, className)}>
        <span className={cn("font-semibold whitespace-nowrap tnum", tone(amountMinor))}>{formatMoney(Math.abs(amountMinor), currency)}</span>
        <span className="text-muted-foreground">{theyOweYou ? (name ? `${name} owes you` : "owed to you") : name ? `you owe ${name}` : "you owe"}</span>
      </span>
    );
  }

  return (
    <span className={cn("inline-flex flex-col", text, className)}>
      {balances.map((b) => (
        <span key={b.currency} className="whitespace-nowrap">
          <span className={cn("font-semibold tnum", tone(b.amountMinor))}>{formatMoney(Math.abs(b.amountMinor), b.currency)}</span>{" "}
          {/* The same words as with one currency, so the direction doesn't change with the count. */}
          <span className="text-muted-foreground">{b.amountMinor > 0 ? (name ? `${name} owes you` : "owed to you") : name ? `you owe ${name}` : "you owe"}</span>
        </span>
      ))}
    </span>
  );
}

/** The headline on a person's page: "Sam owes you ₹1,200 · you owe Sam $20". */
export function BalanceSentence({ balances, name, className }: { balances: CurrencyAmount[]; name: string; className?: string }) {
  if (balances.length === 0) {
    return <p className={cn("text-lg text-muted-foreground [overflow-wrap:anywhere]", className)}>You and {name} are all settled.</p>;
  }
  return (
    <p className={cn("text-lg [overflow-wrap:anywhere]", className)}>
      {balances.map((b, i) => (
        <Fragment key={b.currency}>
          {i > 0 ? <span className="text-muted-foreground"> · </span> : null}
          <span className="inline-block">
            {b.amountMinor > 0 ? `${name} owes you ` : `${i === 0 ? "You" : "you"} owe ${name} `}
            <span className={cn("font-semibold whitespace-nowrap tnum", tone(b.amountMinor))}>{formatMoney(Math.abs(b.amountMinor), b.currency)}</span>
          </span>
        </Fragment>
      ))}
    </p>
  );
}

/** Compact for group rows: "₹500 owed to you · you owe $20" — words, not just a + or − sign. */
export function NetBadgeText({ balances }: { balances: CurrencyAmount[] }) {
  return (
    <>
      {balances.map((b, i) => (
        <Fragment key={b.currency}>
          {i > 0 ? " · " : null}
          {b.amountMinor > 0 ? `${formatMoney(b.amountMinor, b.currency)} owed to you` : `you owe ${formatMoney(Math.abs(b.amountMinor), b.currency)}`}
        </Fragment>
      ))}
    </>
  );
}

/**
 * The headline pair on the Friends and group screens, one line per currency.
 * `currency` is only used to print the zero when nothing is outstanding.
 */
export function BalanceSummary({ totals, currency }: { totals: CurrencyTotals[]; currency: string }) {
  const owed = totals.filter((t) => t.owed > 0);
  const owe = totals.filter((t) => t.owe > 0);
  const settled = owed.length === 0 && owe.length === 0;
  const figure = "tnum text-2xl font-semibold tracking-tight whitespace-nowrap sm:text-3xl";
  return (
    <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
      <div>
        <div className="text-sm text-muted-foreground">You are owed</div>
        {owed.length === 0 ? (
          <div className={figure}>{formatMoney(0, currency)}</div>
        ) : (
          owed.map((t) => (
            <div key={t.currency} className={cn(figure, "text-positive")}>
              {formatMoney(t.owed, t.currency)}
            </div>
          ))
        )}
      </div>
      <div>
        <div className="text-sm text-muted-foreground">You owe</div>
        {owe.length === 0 ? (
          <div className={figure}>{formatMoney(0, currency)}</div>
        ) : (
          owe.map((t) => (
            <div key={t.currency} className={cn(figure, "text-negative")}>
              {formatMoney(t.owe, t.currency)}
            </div>
          ))
        )}
      </div>
      {settled ? <p className="self-center text-sm text-muted-foreground">Everything is square.</p> : null}
    </div>
  );
}
