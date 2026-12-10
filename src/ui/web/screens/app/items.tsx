import type { Metadata } from "next";
import Link from "next/link";
import { BoxesIcon, PlusIcon } from "lucide-react";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { Money } from "@/ui/web/components/app/money";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { Badge } from "@/ui/web/components/ui/badge";
import { Button } from "@/ui/web/components/ui/button";
import { ITEM_CATEGORY_META } from "@wepaid/core/domain/constants";
import { formatDate } from "@wepaid/core/domain/dates";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

export const metadata: Metadata = { title: "Items" };

export default async function ItemsPage() {
  const ctx = await requireMember();
  const overview = await app.summaries.items(ctx);
  const { currency, maxYearTotal: maxYear } = overview;
  const items = overview.items;

  const active = items.filter((i) => !i.item.isArchived).sort((a, b) => b.yearTotal - a.yearTotal);
  const archived = items.filter((i) => i.item.isArchived);

  const Card = ({ item: row }: { item: (typeof items)[number] }) => {
    const { item } = row;
    const y = { total: row.yearTotal };
    const a = { total: row.allTimeTotal, lastDate: row.lastDate };
    return (
      <Link
        href={`/items/${item.id}`}
        className="group flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-shadow hover:shadow-md"
      >
        <div className="flex items-start gap-3">
          <ItemEmoji emoji={item.emoji} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium group-hover:underline group-hover:underline-offset-4" title={item.name}>{item.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>{ITEM_CATEGORY_META[item.category].label}</span>
              {item.isArchived ? <Badge variant="secondary" className="h-5 text-xs">Archived</Badge> : null}
            </div>
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-muted-foreground">This year</span>
            <Money minor={y?.total ?? 0} currency={currency} className="text-lg font-semibold" />
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-brand" style={{ width: `${maxYear && y?.total ? Math.max(2, (y.total / maxYear) * 100) : 0}%` }} />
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
          // With no items the empty state's button is the one call to action.
          items.length > 0 ? (
            <Button render={<Link href="/items/new" />}>
              <PlusIcon data-icon="inline-start" /> Add item
            </Button>
          ) : undefined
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((row) => (
              <Card key={row.item.id} item={row} />
            ))}
          </div>
          {archived.length ? (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-muted-foreground select-none hover:text-foreground">
                {archived.length} archived item{archived.length === 1 ? "" : "s"}
              </summary>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {archived.map((row) => (
                  <Card key={row.item.id} item={row} />
                ))}
              </div>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
