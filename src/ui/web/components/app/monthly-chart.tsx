"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMonth, formatMonthLong } from "@/domain/dates";
import { formatMoney } from "@/domain/money";
import type { MonthPoint } from "@/domain/stats";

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

export function MonthlyChart({ data, currency, currentMonth, className }: Props) {
  const max = Math.max(0, ...data.map((d) => d.total));
  const ticks = niceTicks(max);
  const compact = (v: number) => (v === 0 ? "0" : formatMoney(v, currency, { notation: "compact" }));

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
      <div className="h-56 w-full" role="img" aria-label={`Monthly spend for the last ${data.length} months`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
            <XAxis
              dataKey="month"
              tickFormatter={(m: string) => formatMonth(m).split(" ")[0]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              interval={data.length > 8 ? 1 : 0}
            />
            <YAxis
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1]]}
              tickFormatter={compact}
              tickLine={false}
              axisLine={false}
              width={44}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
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
              {data.map((d) => (
                <Cell key={d.month} fill="var(--brand)" fillOpacity={d.month === currentMonth ? 0.45 : 1} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none hover:text-foreground">View as table</summary>
        <table className="mt-2 w-full text-left">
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
