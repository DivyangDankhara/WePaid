import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilIcon, PlusIcon } from "lucide-react";
import { BarList } from "@/components/app/bar-list";
import { EmptyState } from "@/components/app/empty-state";
import { ExpenseList } from "@/components/app/expense-list";
import { MemberAvatar } from "@/components/app/member-avatar";
import { Money } from "@/components/app/money";
import { MonthlyChart } from "@/components/app/monthly-chart";
import { SectionCard } from "@/components/app/section-card";
import { StatTile } from "@/components/app/stat-tile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ITEM_CATEGORY_META } from "@/lib/constants";
import { currentMonthKey, formatDateFull, monthRange, startOfYearISO, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import {
  getActiveMembers,
  getAllMembers,
  getExpenseRows,
  getExpenses,
  getItem,
  getItems,
  getLabelSuggestionsByItem,
} from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { costOfOwnership, filterRange, labelBreakdown, memberTotals, monthlySeries, sumMinor } from "@/lib/stats";

// Resolving (and 404-ing) here, before the streamed shell, is what makes the
// response a real 404 rather than a 200 with a not-found body.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { householdId } = await requireMember();
  const item = await getItem((await params).id, householdId);
  if (!item) notFound();
  return { title: item.name };
}

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { householdId, household, member } = await requireMember();
  const { id } = await params;
  const currency = household.currency;

  const item = await getItem(id, householdId);
  if (!item) notFound();

  const [members, allMembers, items, allRows, expenses] = await Promise.all([
    getActiveMembers(householdId),
    getAllMembers(householdId),
    getItems(householdId),
    getExpenseRows(householdId),
    getExpenses(householdId, { itemId: id, limit: 200 }),
  ]);
  const labelSuggestions = await getLabelSuggestionsByItem(householdId, items);
  const rows = allRows.filter((r) => r.itemId === id);

  const thisMonth = currentMonthKey();
  const today = todayISO();
  const monthTotal = sumMinor(filterRange(rows, monthRange(thisMonth)));
  const yearTotal = sumMinor(filterRange(rows, { from: startOfYearISO(), to: today }));
  const allTotal = sumMinor(rows);
  const ownership = costOfOwnership(item, rows, today);
  const series = monthlySeries(rows, 12, thisMonth);
  const labels = labelBreakdown(rows);
  const maxLabel = labels[0]?.total ?? 0;
  const payers = memberTotals(
    rows,
    allMembers.map((m) => m.id),
  ).members.filter((p) => p.paid > 0);
  const maxPayer = payers[0]?.paid ?? 0;
  const memberById = new Map(allMembers.map((m) => [m.id, m]));

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-muted text-4xl leading-none">{item.emoji}</span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{item.name}</h1>
              <Badge variant="secondary">{ITEM_CATEGORY_META[item.category].label}</Badge>
              {item.isArchived ? <Badge variant="outline">Archived</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {item.purchaseDate ? `Since ${formatDateFull(item.purchaseDate)}` : rows.length ? `${rows.length} expense${rows.length === 1 ? "" : "s"}` : "No expenses yet"}
              {item.notes ? ` · ${item.notes}` : ""}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="This month" value={formatMoney(monthTotal, currency)} />
        <StatTile label="This year" value={formatMoney(yearTotal, currency)} />
        <StatTile label="All time" value={formatMoney(allTotal, currency)} hint={`${rows.length} expense${rows.length === 1 ? "" : "s"}`} />
        <StatTile
          label="Cost of ownership"
          value={formatMoney(ownership.total, currency)}
          hint={
            ownership.since
              ? `${formatMoney(ownership.perMonth, currency)} / month${ownership.purchase ? " incl. purchase" : ""}`
              : "Add a purchase price in Edit"
          }
        />
      </div>

      <SectionCard title="Last 12 months" description={`What ${item.name} cost, month by month`}>
        <MonthlyChart data={series} currency={currency} currentMonth={thisMonth} />
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="By label" description="All time">
          {labels.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nothing to break down yet.</p>
          ) : (
            <BarList
              rows={labels.slice(0, 8).map((l) => ({
                key: l.label,
                label: l.label,
                value: <Money minor={l.total} currency={currency} />,
                ratio: maxLabel ? l.total / maxLabel : 0,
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
              rows={payers.map((p) => {
                const m = memberById.get(p.memberId)!;
                return {
                  key: p.memberId,
                  leading: <MemberAvatar name={m.displayName} color={m.color} size="sm" />,
                  label: m.id === member.id ? "You" : m.displayName,
                  value: <Money minor={p.paid} currency={currency} />,
                  ratio: maxPayer ? p.paid / maxPayer : 0,
                  hint: `${Math.round(p.share * 100)}% of this item`,
                  color: m.color,
                  href: `/expenses?item=${item.id}&member=${m.id}`,
                };
              })}
            />
          )}
        </SectionCard>
      </div>

      <section>
        <h2 className="mb-2 px-1 text-base font-medium">Expenses</h2>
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
          />
        )}
        {expenses.length >= 200 ? (
          <p className="mt-3 text-center text-sm text-muted-foreground">
            Showing the latest 200.{" "}
            <Link href={`/expenses?item=${item.id}`} className="underline underline-offset-4">
              See all
            </Link>
          </p>
        ) : null}
      </section>
    </div>
  );
}
