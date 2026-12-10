import Link from "next/link";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { formatMoney } from "@wepaid/core/domain/money";
import type { Matrix } from "@wepaid/core/domain/stats";

type Props = {
  matrix: Matrix;
  items: { id: string; name: string; emoji: string }[];
  /** Column order as given (callers put "you" first, then join order). */
  members: { id: string; displayName: string; color: string }[];
  currency: string;
  currentMemberId: string;
  /** query string appended to drill-down links, e.g. "&month=2026-09" */
  linkSuffix?: string;
  /** Whole units, as the rest of the page shows them (People). */
  round?: boolean;
};

/**
 * Heat for a cell: a single-hue sequential ramp on value. Dark mode gets a
 * lower ceiling so the printed number keeps ≥ 4.5:1 contrast on the darkest cell.
 */
function heat(value: number, max: number): React.CSSProperties | undefined {
  if (!value) return undefined;
  const t = max ? value / max : 0;
  return {
    ["--heat-light" as string]: `${Math.round(12 + t * 60)}%`,
    ["--heat-dark" as string]: `${Math.round(10 + t * 36)}%`,
  };
}
const HEAT_BG =
  "bg-[color-mix(in_oklch,var(--brand)_var(--heat-light),transparent)] dark:bg-[color-mix(in_oklch,var(--brand)_var(--heat-dark),transparent)]";

/**
 * Items down, members across: how much each person has put into each thing.
 * The number is always printed. On a phone the grid becomes one card per item
 * (its total, then each person's part), so no member and no total is ever
 * off-screen; from `sm` up it is the table.
 */
export function MatrixTable({ matrix, items, members, currency, currentMemberId, linkSuffix = "", round = false }: Props) {
  const rows = items
    .filter((i) => (matrix.itemTotals.get(i.id) ?? 0) > 0)
    .sort((a, b) => (matrix.itemTotals.get(b.id) ?? 0) - (matrix.itemTotals.get(a.id) ?? 0));
  // Callers pass active members plus any departed member who still has money in the period.
  const cols = members;
  const nameOf = (m: { id: string; displayName: string }) => (m.id === currentMemberId ? "You" : m.displayName);
  // A cell's link says the whole fact, not just "₹1,200": a screen reader may land on it without its headers.
  const cellLabel = (m: { id: string; displayName: string }, value: number, item: { name: string }) =>
    `${nameOf(m)} paid ${formatMoney(value, currency, { round })} for ${item.name}`;

  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">No expenses in this period.</p>;

  return (
    <>
      {/* Phone: one card per item. */}
      <ul className="flex flex-col divide-y sm:hidden">
        {rows.map((it) => (
          <li key={it.id} className="py-3 first:pt-0">
            <div className="flex items-baseline justify-between gap-3">
              <Link href={`/items/${it.id}`} className="inline-flex min-w-0 items-center gap-2 font-medium hover:underline hover:underline-offset-4 touch:min-h-11">
                <span aria-hidden>{it.emoji}</span>
                <span className="truncate" title={it.name}>{it.name}</span>
              </Link>
              <Money minor={matrix.itemTotals.get(it.id) ?? 0} currency={currency} round={round} className="shrink-0 font-semibold" />
            </div>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {cols
                .filter((m) => (matrix.cells.get(it.id)?.get(m.id) ?? 0) > 0)
                .map((m) => {
                  const v = matrix.cells.get(it.id)!.get(m.id)!;
                  return (
                    <li key={m.id}>
                      <Link
                        href={`/expenses?item=${it.id}&member=${m.id}${linkSuffix}`}
                        aria-label={cellLabel(m, v, it)}
                        className={`tnum inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs touch:min-h-11 ${HEAT_BG}`}
                        style={heat(v, matrix.max)}
                      >
                        {/* A card-coloured ring keeps the avatar from dissolving into the shaded chip. */}
                        <MemberAvatar name={m.displayName} color={m.color} size="xs" className="ring-2 ring-card" />
                        <span>{nameOf(m)}</span>
                        <Money minor={v} currency={currency} round={round} className="font-medium" />
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </li>
        ))}
        <li className="pt-3">
          <div className="text-xs font-medium text-muted-foreground">Total per person</div>
          {/* Two columns when they fit, one on a narrow screen (320px), so names are not cut to a letter. */}
          <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-4 gap-y-1 text-sm">
            {cols.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <MemberAvatar name={m.displayName} color={m.color} size="xs" />
                  <span className="truncate" title={nameOf(m)}>{nameOf(m)}</span>
                </span>
                <Money minor={matrix.memberTotals.get(m.id) ?? 0} currency={currency} round={round} className="font-semibold" />
              </li>
            ))}
          </ul>
          <div className="mt-2 flex justify-between border-t pt-2 text-sm font-semibold">
            <span>Total</span>
            <Money minor={matrix.grand} currency={currency} round={round} />
          </div>
        </li>
      </ul>

      {/* Tablet and up: the grid. A named, focusable region, so it can be scrolled with the keyboard. */}
      <div role="region" aria-label="Who paid for what, by item and person" tabIndex={0} className="-mx-4 hidden overflow-x-auto px-4 sm:block">
        {/* Fixed layout: every person's column is the same width, so the heat-map cells are the same size. */}
        <table className="w-full min-w-[32rem] table-fixed border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Amount each person paid, by item</caption>
          <colgroup>
            <col className="w-40" />
            {cols.map((m) => (
              <col key={m.id} />
            ))}
            <col className="w-28" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-card py-2 pr-3 text-left text-xs font-medium text-muted-foreground">Item</th>
              {cols.map((m) => (
                <th key={m.id} scope="col" className="px-2 py-2 text-right text-xs font-medium text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <MemberAvatar name={m.displayName} color={m.color} size="xs" />
                    {nameOf(m)}
                  </span>
                </th>
              ))}
              <th scope="col" className="sticky right-0 z-10 bg-card py-2 pl-3 text-right text-xs font-medium text-muted-foreground">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((it) => {
              const rowTotal = matrix.itemTotals.get(it.id) ?? 0;
              return (
                <tr key={it.id} className="group">
                  <th scope="row" className="sticky left-0 z-10 bg-card py-1.5 pr-3 text-left font-normal">
                    <Link href={`/items/${it.id}`} className="inline-flex items-center gap-2 font-medium hover:underline hover:underline-offset-4 touch:min-h-11">
                      <span aria-hidden>{it.emoji}</span>
                      <span className="max-w-60 truncate" title={it.name}>
                        {it.name}
                      </span>
                    </Link>
                  </th>
                  {cols.map((m) => {
                    const v = matrix.cells.get(it.id)?.get(m.id) ?? 0;
                    return (
                      <td key={m.id} className="px-1 py-1">
                        {v ? (
                          <Link
                            href={`/expenses?item=${it.id}&member=${m.id}${linkSuffix}`}
                            aria-label={cellLabel(m, v, it)}
                            className={`tnum block rounded-md px-2 py-1.5 text-right transition-colors hover:ring-1 hover:ring-foreground/20 ${HEAT_BG}`}
                            style={heat(v, matrix.max)}
                          >
                            <Money minor={v} currency={currency} round={round} className="font-medium" />
                          </Link>
                        ) : (
                          // Nothing to drill into: plain text, not a link to an empty list.
                          <span className="block px-2 py-1.5 text-right text-muted-foreground">
                            <span aria-hidden>–</span>
                            <span className="sr-only">nothing</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="tnum sticky right-0 z-10 bg-card py-1.5 pl-3 text-right font-semibold">
                    <Money minor={rowTotal} currency={currency} round={round} />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t">
              <th scope="row" className="sticky left-0 z-10 bg-card pt-2 pr-3 text-left text-xs font-medium text-muted-foreground">Total</th>
              {cols.map((m) => (
                <td key={m.id} className="tnum px-3 pt-2 text-right font-semibold">
                  <Money minor={matrix.memberTotals.get(m.id) ?? 0} currency={currency} round={round} />
                </td>
              ))}
              <td className="tnum sticky right-0 z-10 bg-card pt-2 pl-3 text-right font-semibold">
                <Money minor={matrix.grand} currency={currency} round={round} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 hidden text-xs text-muted-foreground sm:block">Darker cells: more paid.</p>
    </>
  );
}
