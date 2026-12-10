"use client";

import { useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { formatMonthLong } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import type { MonthPoint } from "@wepaid/core/domain/stats";

type Props = {
  data: MonthPoint[];
  currency: string;
  /** The month still in progress — drawn lighter so a half month doesn't read as a dip. */
  currentMonth: string;
  className?: string;
};

function niceTicks(max: number): number[] {
  if (max <= 0) return [0];
  const rough = max / 3;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? pow * 10;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) ticks.push(v);
  return ticks;
}

// Recharts is ~100 KB gzipped: loaded after the page, not with it. The summary and the table below
// are rendered with the page, so nothing is missing while the bars load.
const MonthlyBars = dynamic(() => import("@/ui/web/components/app/monthly-bars").then((m) => m.MonthlyBars), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-lg bg-muted/40" />,
});

// From 640px every month fits a label; narrower, every other one, counted back from the
// latest so the month you are in is always labelled.
const WIDE = "(min-width: 640px)";
const subscribeWide = (onChange: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};

export function MonthlyChart({ data, currency, currentMonth, className }: Props) {
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false);
  const monthTicks = wide || data.length <= 8 ? data.map((d) => d.month) : data.filter((_, i) => (data.length - 1 - i) % 2 === 0).map((d) => d.month);
  const max = Math.max(0, ...data.map((d) => d.total));
  const ticks = niceTicks(max);
  const compact = (v: number) => (v === 0 ? "0" : formatMoney(v, currency, { notation: "compact" }));
  // Wide enough for the longest tick label at 12px (~7.5px a character, plus the gap to the bars):
  // a fixed width cut the currency off ("000 €", "ED 15K") for anything but short rupee labels.
  const axisWidth = Math.min(96, Math.max(32, Math.ceil(Math.max(...ticks.map((t) => compact(t).length)) * 7.5) + 8));

  if (max === 0) {
    return (
      <div className={className}>
        <div className="flex h-56 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
          Nothing spent in the last {data.length} months yet.
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="h-56 w-full" role="img" aria-label={summarise(data, currency, currentMonth)}>
        <MonthlyBars data={data} currency={currency} currentMonth={currentMonth} monthTicks={monthTicks} ticks={ticks} axisWidth={axisWidth} />
      </div>
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="inline-flex min-h-6 cursor-pointer items-center py-1 select-none hover:text-foreground touch:py-3.5">View as table</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">Spend per month</caption>
          <thead>
            <tr className="border-b">
              <th className="py-1 font-medium">Month</th>
              <th className="py-1 text-right font-medium">Spent</th>
              <th className="py-1 text-right font-medium">Expenses</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.month} className="border-b border-border/50">
                <td className="py-1">{formatMonthLong(d.month)}</td>
                <td className="tnum py-1 text-right text-foreground">{formatMoney(d.total, currency)}</td>
                <td className="tnum py-1 text-right">{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** "Last 12 months. December so far ₹17,758; highest March ₹37,209.": what the picture shows, in words. */
function summarise(data: MonthPoint[], currency: string, currentMonth: string) {
  const last = data.at(-1);
  const top = data.reduce<MonthPoint | undefined>((best, d) => (!best || d.total > best.total ? d : best), undefined);
  const parts = [`Monthly spend, last ${data.length} months.`];
  if (last) parts.push(`${formatMonthLong(last.month)}${last.month === currentMonth ? " so far" : ""} ${formatMoney(last.total, currency)};`);
  if (top) parts.push(`highest ${formatMonthLong(top.month)} ${formatMoney(top.total, currency)}.`);
  return parts.join(" ");
}
