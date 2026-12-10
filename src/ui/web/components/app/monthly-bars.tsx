"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMonth, formatMonthLong } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import type { MonthPoint } from "@wepaid/core/domain/stats";

/** The bars of MonthlyChart, in their own module so the chart library loads after the page. */
export function MonthlyBars({
  data,
  currency,
  currentMonth,
  monthTicks,
  ticks,
  axisWidth,
}: {
  data: MonthPoint[];
  currency: string;
  currentMonth: string;
  monthTicks: string[];
  ticks: number[];
  axisWidth: number;
}) {
  const compact = (v: number) => (v === 0 ? "0" : formatMoney(v, currency, { notation: "compact" }));
  return (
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
          tick={{ fill: "var(--muted-foreground)", fontSize: 12, style: { fontVariantNumeric: "tabular-nums" } }}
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
          tick={{ fill: "var(--muted-foreground)", fontSize: 12, style: { fontVariantNumeric: "tabular-nums" } }}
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
  );
}
