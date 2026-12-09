"use client";

import { useSyncExternalStore } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMonth, formatMonthLong } from "@wepaid/core/domain/dates";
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
        <ResponsiveContainer width="100%" height="100%">
          {/* The tooltip follows the whole month column, not just the bar; a narrower gap keeps
              bars easy to see on a phone while maxBarSize holds the ≤ 24px rule on wide screens. */}
          {/* One picture with a summary for assistive tech (the table below has every value):
              Recharts' keyboard layer would add an unnamed focus stop inside role="img". */}
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="20%" accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
            <XAxis
              dataKey="month"
              tickFormatter={(m: string) => formatMonth(m).split(" ")[0]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              ticks={monthTicks}
              interval={0}
            />
            <YAxis
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1]]}
              tickFormatter={compact}
              tickLine={false}
              axisLine={false}
              width={axisWidth}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as MonthPoint | undefined;
                if (!active || !p) return null;
                return (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
                    <div className="font-medium text-popover-foreground">
                      {formatMonthLong(p.month)}
                      {p.month === currentMonth ? <span className="text-muted-foreground"> · so far</span> : null}
                    </div>
                    <div className="tnum mt-0.5 text-sm font-semibold text-popover-foreground">{formatMoney(p.total, currency)}</div>
                    <div className="text-muted-foreground">
                      {p.count} expense{p.count === 1 ? "" : "s"}
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="total" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {/* The month in progress is drawn lighter so half a month doesn't read as a dip;
                  its full-strength outline keeps the bar itself at ≥ 3:1 against the card. */}
              {data.map((d) =>
                d.month === currentMonth ? (
                  <Cell key={d.month} fill="var(--brand)" fillOpacity={0.35} stroke="var(--brand)" strokeWidth={1.5} />
                ) : (
                  <Cell key={d.month} fill="var(--brand)" />
                ),
              )}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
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
