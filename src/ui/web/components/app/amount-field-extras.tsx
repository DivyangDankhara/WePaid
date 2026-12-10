"use client";

import { amountProblemMessage } from "@wepaid/core/application/validation";
import { formatMoney, parseMinor } from "@wepaid/core/domain/money";
import { FieldError } from "@/ui/web/components/ui/field";

/**
 * A big amount input's type size for what is in it: it steps down as the number gets longer, so
 * "10000000.99" shows every digit instead of being cut off on a phone.
 */
export function amountTextSize(value: string | undefined, base: "5xl" | "4xl" = "5xl"): string {
  const n = (value ?? "").length;
  if (base === "5xl") return n > 11 ? "text-3xl" : n > 8 ? "text-4xl" : "text-5xl";
  return n > 12 ? "text-2xl" : n > 9 ? "text-3xl" : "text-4xl";
}

/**
 * Under the amount: the error after a submit, otherwise the amount as it will be saved ("₹1,500.50"),
 * or — while what is typed doesn't parse — what is wrong with it, muted rather than red, so a
 * too-large or malformed amount says so before Save instead of the preview just vanishing.
 */
export function AmountPreview({ value, currency, error }: { value: string | undefined; currency: string; error?: { message?: string } }) {
  const typed = (value ?? "").trim();
  const parsed = typed ? parseMinor(typed, currency) : null;
  const preview = parsed?.ok && parsed.minor > 0 ? formatMoney(parsed.minor, currency) : null;
  const hint = !error && parsed && !parsed.ok ? amountProblemMessage(parsed.problem, currency) : null;
  if (!error && !preview && !hint) return null;
  return (
    <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
      <FieldError errors={[error]} className="text-xs" />
      <span className="tnum ml-auto text-right" aria-live="polite">
        {preview ?? hint}
      </span>
    </div>
  );
}
