import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilIcon, PlusIcon } from "lucide-react";
import { BarList } from "@/ui/web/components/app/bar-list";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { ExpenseList } from "@/ui/web/components/app/expense-list";
import { ItemArchiveButton } from "@/ui/web/components/app/item-danger-zone";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { MonthlyChart } from "@/ui/web/components/app/monthly-chart";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { StatTile } from "@/ui/web/components/app/stat-tile";
import { Badge } from "@/ui/web/components/ui/badge";
import { Button } from "@/ui/web/components/ui/button";
import { ITEM_CATEGORY_META } from "@wepaid/core/domain/constants";
import { formatDateFull } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

// Resolving (and 404-ing) here, before the streamed shell, is what makes the
// response a real 404 rather than a 200 with a not-found body.
/** The item page shows the latest few; the full, filterable list is Expenses with this item. */
const RECENT = 20;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const ctx = await requireMember();
  const item = await app.items.get(ctx, (await params).id).catch(() => null);
  if (!item) notFound();
  return { title: item.name };
}

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireMember();
  const { household, member } = ctx;
  const { id } = await params;
  const currency = household.currency;

  // The numbers come from the same read-model as GET /api/v1/items/:id/summary.
  const item = await app.items.get(ctx, id).catch(() => null);
  if (!item) notFound();
  const [summary, members, items, expenses, labelInfo] = await Promise.all([
    app.summaries.item(ctx, id),
    app.household.listMembers(ctx),
    app.items.list(ctx),
    app.expenses.list(ctx, { itemId: id, limit: RECENT }),
    app.expenses.labels(ctx),
  ]);
  const labelSuggestions = labelInfo.byItem;
  const dayTotals = await app.expenses.dayTotals(ctx, { itemId: id }, expenses.map((e) => e.date));
  const expenseCount = summary.expenseCount;
  const { monthTotal, yearTotal, allTimeTotal: allTotal, ownership, series, labels, payers } = summary;
  const thisMonth = summary.month;

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span aria-hidden className="inline-flex size-16 shrink-0 items-center justify-center rounded-2xl bg-muted text-4xl leading-none">{item.emoji}</span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{item.name}</h1>
              <Badge variant="secondary">{ITEM_CATEGORY_META[item.category].label}</Badge>
              {item.isArchived ? <Badge variant="outline">Archived</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {item.purchaseDate ? `Since ${formatDateFull(item.purchaseDate)}` : expenseCount ? `${expenseCount} expense${expenseCount === 1 ? "" : "s"}` : "No expenses yet"}
            </p>
            {item.notes ? <p className="mt-1 line-clamp-3 text-sm whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]" title={item.notes}>{item.notes}</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" render={<Link href={`/items/${item.id}/edit`} />}>
            <PencilIcon data-icon="inline-start" /> Edit
          </Button>
          {!item.isArchived ? (
            <Button render={<Link href={`/expenses/new?item=${item.id}`} />}>
              <PlusIcon data-icon="inline-start" /> Add expense
            </Button>
          ) : null}
        </div>
      </div>

      {item.isArchived ? (
        // An archived item says so, and how to bring it back, where you are looking at it.
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm">
          <span className="text-muted-foreground">Archived: hidden when adding an expense. Its history and totals stay.</span>
          <ItemArchiveButton itemId={item.id} name={item.name} isArchived />
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="This month" value={formatMoney(monthTotal, currency, { round: true })} />
        <StatTile label="This year" value={formatMoney(yearTotal, currency, { round: true })} />
        <StatTile label="All time" value={formatMoney(allTotal, currency, { round: true })} hint={`${expenseCount} expense${expenseCount === 1 ? "" : "s"}`} />
        {item.purchasePriceMinor == null ? (
          // Without a purchase price "cost of ownership" is just All time again: show the monthly rate.
          <StatTile
            label="Per month"
            value={ownership.since ? formatMoney(ownership.perMonth, currency, { round: true }) : "—"}
            hint="Add a purchase price in Edit for the cost of ownership"
          />
        ) : (
          <StatTile
            label="Cost of ownership"
            value={formatMoney(ownership.total, currency, { round: true })}
            hint={
              // A price with no purchase date would be spread over the months since the first
              // expense ("₹74,444 / month"): no monthly figure until the date is known.
              !item.purchaseDate
                ? "Add the purchase date in Edit for a monthly figure"
                : `${formatMoney(ownership.perMonth, currency)} a month, incl. purchase`
            }
          />
        )}
      </div>

      <SectionCard title="Last 12 months" description={`What ${item.name} cost, month by month`}>
        <MonthlyChart data={series} currency={currency} currentMonth={thisMonth} />
      </SectionCard>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SectionCard title="By label" description="All time">
          {labels.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nothing to break down yet.</p>
          ) : (
            <BarList
              rows={labels.slice(0, 8).map((l) => ({
                key: l.label,
                label: l.label,
                value: <Money minor={l.total} currency={currency} />,
                ratio: l.share,
                hint: `${Math.round(l.share * 100)}% · ${l.count} expense${l.count === 1 ? "" : "s"}`,
                href: `/expenses?item=${item.id}&label=${encodeURIComponent(l.label)}`,
              }))}
            />
          )}
        </SectionCard>
        <SectionCard title="Who paid" description={`Who has put money into ${item.name}`}>
          {payers.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nobody yet.</p>
          ) : (
            <BarList
              rows={payers.map((p) => ({
                key: p.memberId,
                leading: <MemberAvatar name={p.displayName} color={p.color} size="sm" />,
                label: p.memberId === member.id ? "You" : p.displayName,
                value: <Money minor={p.paid} currency={currency} />,
                ratio: p.share,
                hint: `${Math.round(p.share * 100)}% of this item`,
                href: `/expenses?item=${item.id}&member=${p.memberId}`,
              }))}
            />
          )}
        </SectionCard>
      </div>

      <section>
        <h2 className="mb-2 text-base font-medium">Expenses</h2>
        {expenses.length === 0 ? (
          <EmptyState
            title="No expenses yet"
            description={`Record the first thing spent on ${item.name}.`}
            action={
              !item.isArchived ? (
                <Button render={<Link href={`/expenses/new?item=${item.id}`} />}>
                  <PlusIcon data-icon="inline-start" /> Add expense
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ExpenseList
            expenses={expenses}
            items={items}
            members={members}
            labelSuggestions={labelSuggestions}
            currency={currency}
            currentMemberId={member.id}
            hideItem
            timeZone={household.timeZone}
            dayTotals={dayTotals}
          />
        )}
        {expenseCount > expenses.length ? (
          <p className="mt-3 text-center text-sm text-muted-foreground">
            The latest {expenses.length} of {expenseCount}.{" "}
            <Link href={`/expenses?item=${item.id}`} className="font-medium text-foreground underline underline-offset-4 touch:inline-flex touch:min-h-11 touch:items-center">
              See all {expenseCount} in Expenses
            </Link>
          </p>
        ) : null}
      </section>
    </div>
  );
}
