import { cn } from "cn";
import { formatMoney, minorUnitsFor, type FormatMoneyOptions } from "@wepaid/core/domain/money";

type Props = FormatMoneyOptions & {
  minor: number;
  currency: string;
  className?: string;
  /** colour by sign (for deltas) */
  tone?: boolean;
};

/**
 * An amount in minor units. Every `formatMoney` option passes through (`round`, `signed`,
 * `notation`, `trimZeros`). With `tone`, the colour follows the figure as shown, so a
 * `round`ed ₹0.30 prints "₹0" in the neutral colour rather than green.
 */
export function Money({ minor, currency, className, tone, ...opts }: Props) {
  const unit = 10 ** minorUnitsFor(currency);
  const shown = opts.round ? Math.round(minor / unit) * unit : minor;
  return (
    <span
      className={cn(
        "tnum",
        tone && shown > 0 && "text-positive",
        tone && shown < 0 && "text-negative",
        className,
      )}
    >
      {formatMoney(minor, currency, opts)}
    </span>
  );
}
