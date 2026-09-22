import Link from "next/link";
import { ArrowRightIcon, BoxesIcon, PlusIcon, WalletIcon } from "lucide-react";
import { BarList } from "@/components/app/bar-list";
import { EmptyState } from "@/components/app/empty-state";
import { ExpenseList } from "@/components/app/expense-list";
import { ItemEmoji } from "@/components/app/item-emoji";
import { MemberAvatar } from "@/components/app/member-avatar";
import { Money } from "@/components/app/money";
import { MonthlyChart } from "@/components/app/monthly-chart";
import { SectionCard } from "@/components/app/section-card";
import { StatTile } from "@/components/app/stat-tile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { currentMonthKey, formatMonth, formatMonthLong, monthRange, shiftMonthKey, startOfYearISO, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getPersonalExpenseRows } from "@/lib/personal-queries";
import {
  getActiveMembers,
  getExpenseRows,
  getExpenses,
  getItems,
  getLabelSuggestionsByItem,
} from "@/lib/queries";
import { requireMember } from "@/lib/session";
import {
  filterRange,
  firstPaidDates,
  itemTotals,
  memberTotals,
  monthlySeries,
  presenceOf,
  rankItems,
  sumMinor,
} from "@/lib/stats";

export default async function DashboardPage() {
  const { householdId, household, member, session } = await requireMember();
  const currency = household.currency;

  const [members, items, rows, recent, personalRows] = await Promise.all([
    getActiveMembers(householdId),
    getItems(householdId, { includeArchived: true }),
    getExpenseRows(householdId),
    getExpenses(householdId, { limit: 8 }),
    getPersonalExpenseRows(session.user.id),
  ]);
  const activeItems = items.filter((i) => !i.isArchived);
  const labelSuggestions = await getLabelSuggestionsByItem(householdId, activeItems);

  const thisMonth = currentMonthKey();
  const lastMonth = shiftMonthKey(thisMonth, -1);
  const thisRange = monthRange(thisMonth);
  const lastRange = monthRange(lastMonth);
  const yearRange = { from: startOfYearISO(), to: todayISO() };

  const monthTotal = sumMinor(filterRange(rows, thisRange));
  const lastMonthTotal = sumMinor(filterRange(rows, lastRange));
  const yearTotal = sumMinor(filterRange(rows, yearRange));
  const allTime = sumMinor(rows);

  const itemById = new Map(items.map((i) => [i.id, i]));
  const rankedMonth = rankItems(itemTotals(rows, thisRange)).slice(0, 6);
  const maxItem = rankedMonth[0]?.total ?? 0;

  const presenceCtx = { householdCreatedAt: household.createdAt, firstPaid: firstPaidDates(rows) };
  const people = memberTotals(rows, members.map((m) => presenceOf(m, presenceCtx)), thisRange);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const series = monthlySeries(rows, 12, thisMonth);

  const monthDelta =
    lastMonthTotal > 0 ? Math.round(((monthTotal - lastMonthTotal) / lastMonthTotal) * 100) : null;
  const personalMonth = sumMinor(filterRange(personalRows, thisRange));

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-6 py-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to {household.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Start by adding the things your household shares — the car, the kitchen, the geyser.
          </p>
        </div>
        <EmptyState
          icon={<BoxesIcon />}
          title="No items yet"
          description="Every expense is tagged to an item, so add one or two before recording spend."
          action={
            <Button render={<Link href="/items/new" />}>
              <PlusIcon data-icon="inline-start" /> Add your first item
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm text-muted-foreground">{formatMonthLong(thisMonth)}</div>
          <h1 className="mt-0.5 text-4xl font-semibold tracking-tight sm:text-5xl">{formatMoney(monthTotal, currency)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {monthDelta === null
              ? lastMonthTotal === 0
                ? "Nothing recorded last month"
                : ""
              : `${monthDelta > 0 ? "+" : ""}${monthDelta}% vs ${formatMonth(lastMonth)} (${formatMoney(lastMonthTotal, currency)})`}
          </p>
        </div>
        <Button render={<Link href="/expenses/new" />} size="lg" className="hidden lg:inline-flex">
          <PlusIcon data-icon="inline-start" /> Add expense
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile label="Last month" value={formatMoney(lastMonthTotal, currency)} hint={formatMonth(lastMonth)} />
        <StatTile label="This year" value={formatMoney(yearTotal, currency)} hint={`since 1 Jan ${new Date().getFullYear()}`} />
        <StatTile label="All time" value={formatMoney(allTime, currency)} hint={`${rows.length} expense${rows.length === 1 ? "" : "s"}`} className="col-span-2 sm:col-span-1" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="Where it went this month"
          description="Household spend by item"
          action={
            <Button variant="ghost" size="sm" render={<Link href="/items" />}>
              All items <ArrowRightIcon data-icon="inline-end" />
            </Button>
          }
        >
          {rankedMonth.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No expenses yet this month.</p>
          ) : (
            <BarList
              rows={rankedMonth.map((r) => {
                const it = itemById.get(r.itemId);
                return {
                  key: r.itemId,
                  leading: <ItemEmoji emoji={it?.emoji ?? "📦"} size="sm" />,
                  label: it?.name ?? "Unknown item",
                  value: <Money minor={r.total} currency={currency} />,
                  ratio: maxItem ? r.total / maxItem : 0,
                  hint: `${Math.round(r.share * 100)}% · ${r.count} expense${r.count === 1 ? "" : "s"}`,
                  href: `/items/${r.itemId}`,
                };
              })}
            />
          )}
        </SectionCard>

        <SectionCard
          title="Who paid this month"
          description={
            !people.total
              ? "Equal share across active members"
              : people.prorated
                ? `Full-month share is ${formatMoney(people.fairShare, currency)}; newcomers are pro-rated`
                : `Equal share is ${formatMoney(people.fairShare, currency)} each`
          }
          action={
            <Button variant="ghost" size="sm" render={<Link href="/people" />}>
              People <ArrowRightIcon data-icon="inline-end" />
            </Button>
          }
        >
          <ul className="flex flex-col divide-y">
            {people.members.map((p) => {
              const m = memberById.get(p.memberId)!;
              return (
                <li key={p.memberId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <MemberAvatar name={m.displayName} color={m.color} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {m.id === member.id ? "You" : m.displayName}
                    </div>
                    <div className="text-xs text-muted-foreground">{Math.round(p.share * 100)}% of the month</div>
                  </div>
                  <div className="text-right">
                    <Money minor={p.paid} currency={currency} className="block text-sm font-semibold" />
                    {people.total ? (
                      <Badge variant="outline" className="mt-0.5 h-auto py-0 text-[10px]">
                        <Money minor={p.delta} currency={currency} signed tone /> {p.delta >= 0 ? "ahead" : "behind"}
                      </Badge>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      </div>

      <SectionCard title="Last 12 months" description="Total household spend per month">
        <MonthlyChart data={series} currency={currency} currentMonth={thisMonth} />
      </SectionCard>

      <Link href="/me" className="flex items-center gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-shadow hover:shadow-md">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <WalletIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">Your personal spending</div>
          <div className="text-xs text-muted-foreground">
            {personalRows.length
              ? `${formatMoney(personalMonth, currency)} this month, just yours · budgets and categories`
              : "Track your own coffee, commute and subscriptions — private to you"}
          </div>
        </div>
        <ArrowRightIcon className="size-4 text-muted-foreground" />
      </Link>

      <section>
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="text-base font-medium">Recent</h2>
          <Link href="/expenses" className="text-sm text-muted-foreground hover:text-foreground">
            All expenses →
          </Link>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            title="No expenses yet"
            description="Tap + to record the first one."
            action={
              <Button render={<Link href="/expenses/new" />}>
                <PlusIcon data-icon="inline-start" /> Add expense
              </Button>
            }
          />
        ) : (
          <ExpenseList
            expenses={recent}
            items={activeItems}
            members={members}
            labelSuggestions={labelSuggestions}
            currency={currency}
            currentMemberId={member.id}
          />
        )}
      </section>
    </div>
  );
}
