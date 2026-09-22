import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, PlusIcon, SlidersHorizontalIcon, WalletIcon } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { ItemEmoji } from "@/components/app/item-emoji";
import { Money } from "@/components/app/money";
import { MonthlyChart } from "@/components/app/monthly-chart";
import { SectionCard } from "@/components/app/section-card";
import { StatTile } from "@/components/app/stat-tile";
import { BudgetMeter, paceLabel } from "@/components/personal/budget-meter";
import { PersonalExpenseList } from "@/components/personal/personal-expense-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { budgetStatus, categorySpend } from "@/lib/budget";
import { currentMonthKey, formatMonth, formatMonthLong, monthRange, shiftMonthKey, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import {
  getPersonalCategories,
  getPersonalExpenseRows,
  getPersonalExpenses,
  getPersonalLabelSuggestions,
  requirePersonal,
} from "@/lib/personal-queries";
import { getExpenseRows } from "@/lib/queries";
import { filterRange, monthlySeries, sumMinor } from "@/lib/stats";

export const metadata: Metadata = { title: "Me" };

export default async function PersonalDashboardPage() {
  const { userId, profile, member, householdId, household } = await requirePersonal();
  const currency = profile.currency;
  const [categories, rows, recent, labelSuggestions, householdRows] = await Promise.all([
    getPersonalCategories(userId, { includeArchived: true }),
    getPersonalExpenseRows(userId),
    getPersonalExpenses(userId, { limit: 8 }),
    getPersonalLabelSuggestions(userId),
    getExpenseRows(householdId),
  ]);
  const activeCategories = categories.filter((c) => !c.isArchived);

  const today = todayISO();
  const thisMonth = currentMonthKey();
  const lastMonth = shiftMonthKey(thisMonth, -1);
  const thisRange = monthRange(thisMonth);

  const monthTotal = sumMinor(filterRange(rows, thisRange));
  const lastMonthTotal = sumMinor(filterRange(rows, monthRange(lastMonth)));
  const overall = budgetStatus(profile.monthlyBudgetMinor, monthTotal, thisMonth, today);
  const byCategory = categorySpend(rows, categories, thisMonth, today).filter((c) => c.spent > 0 || c.status);
  const maxCat = Math.max(0, ...byCategory.map((c) => c.spent));
  const series = monthlySeries(rows, 12, thisMonth);

  // What this person paid into the household this month — the other half of "what did I spend".
  const paidForHousehold = sumMinor(filterRange(householdRows, thisRange).filter((r) => r.paidByMemberId === member.id));
  const sameCurrency = household.currency === currency;

  const budgetHint = overall.budget
    ? overall.pace === "over"
      ? `${formatMoney(-overall.remaining, currency)} over · ${overall.daysLeft} day${overall.daysLeft === 1 ? "" : "s"} left`
      : `${formatMoney(overall.remaining, currency)} left · ${overall.daysLeft > 0 ? `${formatMoney(overall.perDayLeft, currency)} a day for ${overall.daysLeft} day${overall.daysLeft === 1 ? "" : "s"}` : "last day"}`
    : null;

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm text-muted-foreground">Your spending · {formatMonthLong(thisMonth)}</div>
          <h1 className="mt-0.5 text-4xl font-semibold tracking-tight sm:text-5xl">{formatMoney(monthTotal, currency)}</h1>
          {overall.budget ? (
            <div className="mt-3 max-w-md">
              <BudgetMeter status={overall} />
              <div className="mt-1.5 flex flex-col items-start gap-1.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <span className="text-muted-foreground">{budgetHint}</span>
                <Badge variant={overall.pace === "over" ? "destructive" : "outline"} className="shrink-0">
                  {paceLabel(overall)} · {Math.round(overall.ratio * 100)}% of {formatMoney(overall.budget, currency)}
                </Badge>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              No monthly budget yet.{" "}
              <Link href="/me/categories" className="underline underline-offset-4 hover:text-foreground">
                Set one
              </Link>{" "}
              to see what you can still spend.
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" render={<Link href="/me/categories" />}>
            <SlidersHorizontalIcon data-icon="inline-start" /> Budgets
          </Button>
          <Button render={<Link href="/me/expenses/new" />} size="lg" className="hidden lg:inline-flex">
            <PlusIcon data-icon="inline-start" /> Add expense
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile label="Last month" value={formatMoney(lastMonthTotal, currency)} hint={formatMonth(lastMonth)} />
        <StatTile
          label="Paid for the household"
          value={formatMoney(paidForHousehold, household.currency)}
          hint={`${formatMonth(thisMonth)} · shared things`}
        />
        <StatTile
          label="Total out of pocket"
          value={sameCurrency ? formatMoney(monthTotal + paidForHousehold, currency) : "—"}
          hint={sameCurrency ? "personal + household this month" : "ledgers use different currencies"}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<WalletIcon />}
          title="Nothing personal yet"
          description="Coffee, the metro, a subscription — record it here and it stays yours. Set budgets per category if you like."
          action={
            <Button render={<Link href="/me/expenses/new" />}>
              <PlusIcon data-icon="inline-start" /> Add your first expense
            </Button>
          }
        />
      ) : (
        <>
          <SectionCard
            title="By category"
            description={`${formatMonthLong(thisMonth)} · budgets where set`}
            action={
              <Button variant="ghost" size="sm" render={<Link href="/me/categories" />}>
                Manage <ArrowRightIcon data-icon="inline-end" />
              </Button>
            }
          >
            {byCategory.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nothing spent this month yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {byCategory.map(({ category, spent, count, status }) => (
                  <li key={category.id}>
                    <Link href={`/me/expenses?category=${category.id}&month=${thisMonth}`} className="-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-1 hover:bg-muted/60">
                      <ItemEmoji emoji={category.emoji} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm font-medium">{category.name}</span>
                          <span className="tnum shrink-0 text-sm">
                            <Money minor={spent} currency={currency} className="font-semibold" />
                            {status ? (
                              <span className="text-muted-foreground">
                                {" "}
                                / <Money minor={status.budget} currency={currency} />
                              </span>
                            ) : null}
                          </span>
                        </div>
                        {status ? (
                          <>
                            <BudgetMeter status={status} size="sm" className="mt-1.5" />
                            <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                              <span>{paceLabel(status)}</span>
                              <span>
                                {status.remaining >= 0
                                  ? `${formatMoney(status.remaining, currency)} left`
                                  : `${formatMoney(-status.remaining, currency)} over`}
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                              <div className="h-full rounded-full bg-brand" style={{ width: `${maxCat ? Math.max(2, (spent / maxCat) * 100) : 0}%` }} />
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {count} expense{count === 1 ? "" : "s"} · no budget
                            </div>
                          </>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Last 12 months" description="Your personal spend per month">
            <MonthlyChart data={series} currency={currency} currentMonth={thisMonth} />
          </SectionCard>

          <section>
            <div className="mb-2 flex items-baseline justify-between px-1">
              <h2 className="text-base font-medium">Recent</h2>
              <Link href="/me/expenses" className="text-sm text-muted-foreground hover:text-foreground">
                All personal expenses →
              </Link>
            </div>
            <PersonalExpenseList expenses={recent} categories={activeCategories} labelSuggestions={labelSuggestions} currency={currency} />
          </section>
        </>
      )}
    </div>
  );
}
