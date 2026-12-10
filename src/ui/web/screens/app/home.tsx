import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, BoxesIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon, UsersIcon, WalletIcon } from "lucide-react";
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
import { formatMonth, formatMonthLong, isValidMonthKey, shiftMonthKey } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import { requireMemberWithPersonal } from "@/interface/web/session";
import { app } from "@/interface/app";

export const metadata: Metadata = { title: "Home" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const ctx = await requireMemberWithPersonal();
  // ?month=YYYY-MM looks back at an earlier month (the read model takes it; an invalid one is the current month).
  const requested = (await searchParams).month;
  const monthParam = typeof requested === "string" && isValidMonthKey(requested) ? requested : undefined;
  const { household, member, profile } = ctx;
  const currency = household.currency;

  // One read-model for the numbers (shared with GET /api/v1/summary) + the lists this page renders.
  const [summary, members, items, recent, labels, personal] = await Promise.all([
    app.summaries.dashboard(ctx, monthParam),
    app.household.listMembers(ctx),
    app.items.list(ctx),
    app.expenses.list(ctx, { limit: 8 }),
    app.expenses.labels(ctx),
    app.summaries.personal(ctx),
  ]);
  const labelSuggestions = labels.byItem;
  // Recent shows 8 rows: a day's header still gives that day's whole total.
  const recentDayTotals = await app.expenses.dayTotals(ctx, {}, recent.map((e) => e.date));
  const personalMonth = personal.monthTotal;
  const people = summary.people;
  // Headline figures are whole units (₹18,993, not ₹18,992.50); rows keep their paise.
  const money = (minor: number) => formatMoney(minor, currency, { round: true });
  const monthName = formatMonthLong(summary.month).split(" ")[0];
  // Household spending is not split: each person is just what they paid. You first, then everyone else
  // in the order they joined; someone who has left only when they paid something this month.
  const payers = people.members.filter((p) => !p.former || p.paid > 0);
  const peopleRows = [...payers.filter((p) => p.memberId === member.id), ...payers.filter((p) => p.memberId !== member.id)];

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

  // Items but nothing spent yet: a wall of ₹0 tiles says nothing. Show the next step instead.
  if (summary.expenseCount === 0) {
    const steps = [
      { done: true, label: `Add the things you share (${summary.itemCount} so far)` },
      { done: false, label: "Record the first expense" },
      { done: members.length > 1, label: "Invite the rest of the household" },
    ];
    return (
      <div className="flex flex-col gap-6 py-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to {household.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your items are ready. Add the first thing someone paid for.</p>
        </div>
        <ol className="flex flex-col gap-2 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2.5">
              <span
                aria-hidden
                className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs ${step.done ? "bg-positive text-background" : "ring-1 ring-input"}`}
              >
                {step.done ? "✓" : ""}
              </span>
              <span className={step.done ? "text-muted-foreground" : "font-medium"}>
                <span className="sr-only">{step.done ? "Done: " : "To do: "}</span>
                {step.label}
              </span>
            </li>
          ))}
        </ol>
        <Button className="self-start" render={<Link href="/expenses/new" />}>
          <PlusIcon data-icon="inline-start" /> Add the first expense
        </Button>
        {invite}
      </div>
    );
  }

  // Like for like: while the month is running, the 8th is compared with last month's first 8 days,
  // not with all of it (which read "−100%" on every 1st).
  const inProgress = summary.today.startsWith(summary.month);
  const lastName = formatMonth(summary.lastMonth).split(" ")[0];
  const delta = summary.monthToDateDeltaPct;
  const change = delta === null ? "" : delta === 0 ? "level with" : `${delta > 0 ? "up" : "down"} ${Math.abs(delta)}% on`;
  const comparison = inProgress
    ? summary.lastMonthToDateTotal === 0
      ? `So far · nothing by this point in ${lastName}`
      : `So far · ${change} ${money(summary.lastMonthToDateTotal)} by this point in ${lastName}`
    : summary.lastMonthToDateTotal === 0
      ? "Nothing recorded the month before"
      : `${change} ${lastName} (${money(summary.lastMonthToDateTotal)})`.replace(/^./, (c) => c.toUpperCase());

  // "<1%" rather than "0%" for a share that isn't nothing.
  const percent = (share: number) => (share > 0 && share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`);

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <nav aria-label="Month" className="flex items-center gap-1 text-sm text-muted-foreground">
            <Link href={`/home?month=${shiftMonthKey(summary.month, -1)}`} aria-label={`Previous month, ${formatMonthLong(shiftMonthKey(summary.month, -1))}`} className="-ml-1 inline-flex size-7 items-center justify-center rounded-md hover:bg-muted touch:size-11">
              <ChevronLeftIcon className="size-4" />
            </Link>
            <span>{formatMonthLong(summary.month)}</span>
            {inProgress ? null : (
              <Link href={shiftMonthKey(summary.month, 1) >= summary.today.slice(0, 7) ? "/home" : `/home?month=${shiftMonthKey(summary.month, 1)}`} aria-label={`Next month, ${formatMonthLong(shiftMonthKey(summary.month, 1))}`} className="inline-flex size-7 items-center justify-center rounded-md hover:bg-muted touch:size-11">
                <ChevronRightIcon className="size-4" />
              </Link>
            )}
          </nav>
          <h1 className="tnum mt-0.5 text-4xl font-semibold tracking-tight sm:text-5xl">
            <span className="sr-only">Household spending in {formatMonthLong(summary.month)}: </span>
            {money(summary.monthTotal)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{comparison}</p>
        </div>
        {/* No add button here: on wide screens it floats at the bottom right (AddFab), on phones it is the tab bar's "+". */}
      </div>

      {invite}

      {/* Last month is in the line under the headline; two tiles, one row on a phone. */}
      <div className="grid grid-cols-2 gap-3">
        <StatTile label="This year" value={money(summary.yearTotal)} hint={`since 1 Jan ${summary.month.slice(0, 4)}`} />
        <StatTile
          label="All time"
          value={money(summary.allTimeTotal)}
          hint={`${summary.expenseCount} expense${summary.expenseCount === 1 ? "" : "s"}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SectionCard
          title={inProgress ? "Where it went this month" : `Where it went in ${monthName}`}
          description="Household spend by item"
          action={
            <Button variant="ghost" size="sm" render={<Link href="/items" />}>
              Items <ArrowRightIcon data-icon="inline-end" />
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
                ratio: r.share, // share of the total, as the hint says (and as on People)
                hint: `${percent(r.share)} · ${r.count} expense${r.count === 1 ? "" : "s"}`,
                href: `/items/${r.itemId}`,
              }))}
            />
          )}
          {summary.otherItems.count > 0 ? (
            // The rest, so the list still adds up to the headline.
            <Link
              href={`/expenses?month=${summary.month}`}
              className="mt-3 flex justify-between gap-3 px-0 text-sm text-muted-foreground hover:text-foreground touch:min-h-11 touch:items-center"
            >
              <span>
                {summary.otherItems.count} more item{summary.otherItems.count === 1 ? "" : "s"}
              </span>
              <Money minor={summary.otherItems.total} currency={currency} round />
            </Link>
          ) : null}
        </SectionCard>

        <SectionCard
          title={inProgress ? "Who paid this month" : `Who paid in ${monthName}`}
          description={people.total ? `What each person put in, of ${money(people.total)}` : `Nobody has paid for anything in ${monthName} yet`}
          action={
            <Button variant="ghost" size="sm" render={<Link href={`/people?range=month`} />}>
              People <ArrowRightIcon data-icon="inline-end" />
            </Button>
          }
        >
          <BarList
            rows={peopleRows.map((p) => ({
              key: p.memberId,
              leading: <MemberAvatar name={p.displayName} color={p.color} size="sm" />,
              label: p.memberId === member.id ? "You" : p.displayName,
              // Outside the truncated name, so it is never the part that gets cut off.
              badge: p.former ? <span className="text-xs font-normal text-muted-foreground">left</span> : undefined,
              value: <Money minor={p.paid} currency={currency} round />,
              ratio: p.share,
              hint: people.total ? `${percent(p.share)} of ${monthName}'s spend` : "Nothing yet",
              href: `/expenses?member=${p.memberId}&month=${summary.month}`,
            }))}
          />
        </SectionCard>
      </div>

      <SectionCard title="Last 12 months" description="Total household spend per month">
        <MonthlyChart data={summary.series} currency={currency} currentMonth={summary.month} />
      </SectionCard>

      <Link href="/me" className="flex items-center gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-[box-shadow,background-color] hover:bg-muted/50 hover:shadow-md">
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
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-base font-medium">Recent</h2>
          <Link href="/expenses" className="text-sm text-muted-foreground hover:text-foreground touch:-my-3 touch:inline-flex touch:min-h-11 touch:items-center">
            All expenses <ArrowRightIcon data-icon="inline-end" />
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
            dayTotals={recentDayTotals}
          />
        )}
      </section>
    </div>
  );
}
