import Link from "next/link";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import type { Matrix } from "@/domain/stats";

type Props = {
  matrix: Matrix;
  items: { id: string; name: string; emoji: string }[];
  members: { id: string; displayName: string; color: string }[];
  currency: string;
  currentMemberId: string;
  /** query string appended to drill-down links, e.g. "&month=2026-09" */
  linkSuffix?: string;
};

/**
 * Items down, members across: how much each person has put into each thing.
 * Cell shading is a single-hue sequential ramp on value — the number is always printed.
 */
export function MatrixTable({ matrix, items, members, currency, currentMemberId, linkSuffix = "" }: Props) {
  const rows = items
    .filter((i) => (matrix.itemTotals.get(i.id) ?? 0) > 0)
    .sort((a, b) => (matrix.itemTotals.get(b.id) ?? 0) - (matrix.itemTotals.get(a.id) ?? 0));
  // Callers pass active members plus any departed member who still has money in the period.
  const cols = members;

  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">No expenses in this period.</p>;

  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[32rem] border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-card py-2 pr-3 text-left text-xs font-medium text-muted-foreground">Item</th>
            {cols.map((m) => (
              <th key={m.id} className="px-2 py-2 text-right text-xs font-medium text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <MemberAvatar name={m.displayName} color={m.color} size="xs" />
                  {m.id === currentMemberId ? "You" : m.displayName}
                </span>
              </th>
            ))}
            <th className="pl-3 py-2 text-right text-xs font-medium text-muted-foreground">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((it) => {
            const rowTotal = matrix.itemTotals.get(it.id) ?? 0;
            return (
              <tr key={it.id} className="group">
                <td className="sticky left-0 z-10 bg-card py-1.5 pr-3">
                  <Link href={`/items/${it.id}`} className="inline-flex items-center gap-2 font-medium hover:underline hover:underline-offset-4">
                    <span aria-hidden>{it.emoji}</span>
                    <span className="truncate">{it.name}</span>
                  </Link>
                </td>
                {cols.map((m) => {
                  const v = matrix.cells.get(it.id)?.get(m.id) ?? 0;
                  const t = matrix.max ? v / matrix.max : 0;
                  return (
                    <td key={m.id} className="px-1 py-1">
                      <Link
                        href={`/expenses?item=${it.id}&member=${m.id}${linkSuffix}`}
                        className="tnum block rounded-md px-2 py-1.5 text-right transition-colors hover:ring-1 hover:ring-foreground/20"
                        style={{
                          backgroundColor: v ? `color-mix(in oklch, var(--brand) ${Math.round(12 + t * 60)}%, transparent)` : undefined,
                        }}
                      >
                        {v ? <Money minor={v} currency={currency} className="font-medium" /> : <span className="text-muted-foreground/50">–</span>}
                      </Link>
                    </td>
                  );
                })}
                <td className="tnum py-1.5 pl-3 text-right font-semibold">
                  <Money minor={rowTotal} currency={currency} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t">
            <td className="sticky left-0 z-10 bg-card pt-2 pr-3 text-xs font-medium text-muted-foreground">Total</td>
            {cols.map((m) => (
              <td key={m.id} className="tnum px-3 pt-2 text-right font-semibold">
                <Money minor={matrix.memberTotals.get(m.id) ?? 0} currency={currency} />
              </td>
            ))}
            <td className="tnum pt-2 pl-3 text-right font-semibold">
              <Money minor={matrix.grand} currency={currency} />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
