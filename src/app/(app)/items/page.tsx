import type { Metadata } from "next";
import Link from "next/link";
import { BoxesIcon, PlusIcon } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { ItemEmoji } from "@/components/app/item-emoji";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ITEM_CATEGORY_META } from "@/lib/constants";
import { formatDate, startOfYearISO, todayISO } from "@/lib/dates";
import { getExpenseRows, getItems } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { itemTotals } from "@/lib/stats";

export const metadata: Metadata = { title: "Items" };

export default async function ItemsPage() {
  const { householdId, household } = await requireMember();
  const currency = household.currency;
  const [items, rows] = await Promise.all([getItems(householdId, { includeArchived: true }), getExpenseRows(householdId)]);

  const yearTotals = itemTotals(rows, { from: startOfYearISO(), to: todayISO() });
  const allTotals = itemTotals(rows);
  const maxYear = Math.max(0, ...[...yearTotals.values()].map((t) => t.total));

  const active = items
    .filter((i) => !i.isArchived)
    .sort((a, b) => (yearTotals.get(b.id)?.total ?? 0) - (yearTotals.get(a.id)?.total ?? 0));
  const archived = items.filter((i) => i.isArchived);

  const Card = ({ item }: { item: (typeof items)[number] }) => {
    const y = yearTotals.get(item.id);
    const a = allTotals.get(item.id);
    return (
      <Link
        href={`/items/${item.id}`}
        className="group flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-shadow hover:shadow-md"
      >
        <div className="flex items-start gap-3">
          <ItemEmoji emoji={item.emoji} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium group-hover:underline group-hover:underline-offset-4">{item.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>{ITEM_CATEGORY_META[item.category].label}</span>
              {item.isArchived ? <Badge variant="secondary" className="h-4 text-[10px]">Archived</Badge> : null}
            </div>
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-muted-foreground">This year</span>
            <Money minor={y?.total ?? 0} currency={currency} className="text-lg font-semibold" />
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-brand" style={{ width: `${maxYear ? Math.max(2, ((y?.total ?? 0) / maxYear) * 100) : 0}%` }} />
          </div>
        </div>
        <div className="flex items-baseline justify-between text-xs text-muted-foreground">
          <span>
            All time <Money minor={a?.total ?? 0} currency={currency} className="font-medium text-foreground" />
          </span>
          <span>{a?.lastDate ? `Last ${formatDate(a.lastDate)}` : "No expenses yet"}</span>
        </div>
      </Link>
    );
  };

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader
        title="Items"
        description="The things your household shares, ranked by what they cost this year."
        actions={
          <Button render={<Link href="/items/new" />}>
            <PlusIcon data-icon="inline-start" /> Add item
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          icon={<BoxesIcon />}
          title="No items yet"
          description="Add the car, the kitchen, the geyser — whatever the household spends on together."
          action={
            <Button render={<Link href="/items/new" />}>
              <PlusIcon data-icon="inline-start" /> Add your first item
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((item) => (
              <Card key={item.id} item={item} />
            ))}
          </div>
          {archived.length ? (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-muted-foreground select-none hover:text-foreground">
                {archived.length} archived item{archived.length === 1 ? "" : "s"}
              </summary>
              <div className="mt-3 grid gap-3 opacity-80 sm:grid-cols-2 lg:grid-cols-3">
                {archived.map((item) => (
                  <Card key={item.id} item={item} />
                ))}
              </div>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
