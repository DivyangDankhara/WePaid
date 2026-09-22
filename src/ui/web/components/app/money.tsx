import { cn } from "cn";
import { formatMoney, type FormatMoneyOptions } from "@/domain/money";

type Props = FormatMoneyOptions & {
  minor: number;
  currency: string;
  className?: string;
  /** colour by sign (for deltas) */
  tone?: boolean;
};

export function Money({ minor, currency, className, tone, ...opts }: Props) {
  return (
    <span
      className={cn(
        "tnum",
        tone && minor > 0 && "text-positive",
        tone && minor < 0 && "text-negative",
        className,
      )}
    >
      {formatMoney(minor, currency, opts)}
    </span>
  );
}
