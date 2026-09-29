import Link from "next/link";
import { ArrowRightIcon, BoxesIcon, PlusIcon, UsersIcon, WalletIcon } from "lucide-react";
import { BarList } from "@/ui/web/components/app/bar-list";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { ExpenseList } from "@/ui/web/components/app/expense-list";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { MonthlyChart } from "@/ui/web/components/app/monthly-chart";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { StatTile } from "@/ui/web/components/app/stat-tile";
import { ShareInvite } from "@/ui/web/components/settings/settings-forms";
import { Button } from "@/ui/web/components/ui/button";
import { formatMonth, formatMonthLong } from "@wepaid/core/domain/dates";
import { formatMoney, minorUnitsFor } from "@wepaid/core/domain/money";
import { requirePersonal } from "@/interface/web/session";
import { app } from "@/interface/app";

export default async function DashboardPage() {
  const ctx = await requirePersonal();
  const { household, member, profile } = ctx;
  const currency = household.currency;

  // One read-model for the numbers (shared with GET /api/v1/summary) + the lists this page renders.
  const [summary, members, items, recent, labels, personal] = await Promise.all([
    app.summaries.dashboard(ctx),
    app.household.listMembers(ctx),
    app.items.list(ctx),
    app.expenses.list(ctx, { limit: 8 }),
    app.expenses.labels(ctx),
    app.summaries.personal(ctx),
  ]);
  const labelSuggestions = labels.byItem;
  const personalMonth = personal.monthTotal;
  const maxItem = summary.topItems[0]?.total ?? 0;
  const people = summary.people;
  // Headline figures are whole units (₹18,993, not ₹18,992.50); rows keep their paise.
  const money = (minor: number) => formatMoney(minor, currency, { round: true });
  const monthName = formatMonthLong(summary.month).split(" ")[0];
  // You first, then everyone else in the order they joined.
  const peopleRows = [...people.members.filter((p) => p.memberId === member.id), ...people.members.filter((p) => p.memberId !== member.id)];

  // Until someone else joins, the most useful thing on Home is the invite code.
  const invite =
    members.length === 1 ? (
      <section
        aria-labelledby="invite-title"
        className="flex flex-col gap-3 rounded-xl bg-brand-soft/60 p-4 ring-1 ring-brand/20 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <UsersIcon className="size-5" />
          </span>
          <div>
            <h2 id="invite-title" className="font-medium">
              Invite your household
            </h2>
            <p className="text-sm text-muted-foreground">
              WePaid works when everyone adds what they pay. Share this code — they enter it after creating an account.
            </p>
          </div>
        </div>
        <ShareInvite code={household.inviteCode} householdName={household.name} />
      </section>
    ) : null;

  if (summary.itemCount === 0) {
    return (
      <div className="flex flex-col gap-6 py-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to {household.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Start by adding the things your household shares — the car, the kitchen, the geyser.
          </p>
        </div>
        {invite}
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
          <div className="text-sm text-muted-foreground">{formatMonthLong(summary.month)}</div>
          <h1 className="mt-0.5 text-4xl font-semibold tracking-tight sm:text-5xl">
            <span className="sr-only">Household spending in {formatMonthLong(summary.month)}: </span>
            {money(summary.monthTotal)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {summary.monthDeltaPct === null
              ? summary.lastMonthTotal === 0
                ? "Nothing recorded last month"
                : ""
              : `${summary.monthDeltaPct > 0 ? "+" : ""}${summary.monthDeltaPct}% vs ${formatMonth(summary.lastMonth)} (${money(summary.lastMonthTotal)})`}
          </p>
        </div>
        <Button render={<Link href="/expenses/new" />} size="lg" className="hidden lg:inline-flex">
          <PlusIcon data-icon="inline-start" /> Add expense
        </Button>
      </div>

      {invite}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile label="Last month" value={money(summary.lastMonthTotal)} hint={formatMonth(summary.lastMonth)} />
        <StatTile label="This year" value={money(summary.yearTotal)} hint={`since 1 Jan ${summary.month.slice(0, 4)}`} />
        <StatTile
          label="All time"
          value={money(summary.allTimeTotal)}
          hint={`${summary.expenseCount} expense${summary.expenseCount === 1 ? "" : "s"}`}
          className="col-span-2 sm:col-span-1"
        />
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
          {summary.topItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No expenses yet this month.</p>
          ) : (
            <BarList
              rows={summary.topItems.map((r) => ({
                key: r.itemId,
                leading: <ItemEmoji emoji={r.emoji} size="sm" />,
                label: r.name,
                value: <Money minor={r.total} currency={currency} round />,
                ratio: maxItem ? r.total / maxItem : 0,
                hint: `${Math.round(r.share * 100)}% · ${r.count} expense${r.count === 1 ? "" : "s"}`,
                href: `/items/${r.itemId}`,
              }))}
            />
          )}
        </SectionCard>

        <SectionCard
          title="Who paid this month"
          description={
            !people.total
              ? "Ahead or behind their share of the month"
              : people.prorated
                ? `About ${money(people.fairShare)} each on average — split per expense`
                : `About ${money(people.fairShare)} each`
          }
          action={
            <Button variant="ghost" size="sm" render={<Link href="/people" />}>
              People <ArrowRightIcon data-icon="inline-end" />
            </Button>
          }
        >
          <ul className="flex flex-col divide-y">
            {peopleRows.map((p) => (
              <li key={p.memberId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <MemberAvatar name={p.displayName} color={p.color} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">
                    {p.memberId === member.id ? "You" : p.displayName}
                    {p.former ? <span className="font-normal text-muted-foreground"> · left</span> : null}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Paid {money(p.paid)}
                    {people.total ? ` · ${Math.round(p.share * 100)}% of ${monthName}'s spend` : ""}
                  </div>
                </div>
                {/* The number that matters: how far ahead or behind their share they are. */}
                <div className="text-right">
                  <Money minor={p.delta} currency={currency} signed tone round className="block text-base font-semibold" />
                  <div className="text-xs text-muted-foreground">
                    {Math.round(p.delta / 10 ** minorUnitsFor(currency)) === 0 ? "even" : p.delta > 0 ? "ahead" : "behind"}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <SectionCard title="Last 12 months" description="Total household spend per month">
        <MonthlyChart data={summary.series} currency={currency} currentMonth={summary.month} />
      </SectionCard>

      <Link href="/me" className="flex items-center gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-shadow hover:shadow-md">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <WalletIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">Your personal spending</div>
          <div className="text-xs text-muted-foreground">
            {personal.allTimeCount
              ? `${formatMoney(personalMonth, profile.currency, { round: true })} this month, just yours · budgets and categories`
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
            items={items}
            members={members}
            labelSuggestions={labelSuggestions}
            currency={currency}
            currentMemberId={member.id}
            timeZone={household.timeZone}
          />
        )}
      </section>
    </div>
  );
}
