import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, PlusIcon, WalletIcon } from "lucide-react";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { Money } from "@/ui/web/components/app/money";
import { MonthlyChart } from "@/ui/web/components/app/monthly-chart";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { StatTile } from "@/ui/web/components/app/stat-tile";
import { BudgetMeter, PaceLabel } from "@/ui/web/components/personal/budget-meter";
import { PersonalExpenseList } from "@/ui/web/components/personal/personal-expense-list";
import { Badge } from "@/ui/web/components/ui/badge";
import { Button } from "@/ui/web/components/ui/button";
import { formatMonth, formatMonthLong } from "@wepaid/core/domain/dates";
import type { BudgetStatus } from "@wepaid/core/domain/budget";
import { formatMoney } from "@wepaid/core/domain/money";
import { app } from "@/interface/app";
import { requirePersonal } from "@/interface/web/session";

export const metadata: Metadata = { title: "Your spending" };

export default async function PersonalDashboardPage() {
  const ctx = await requirePersonal();
  const { profile } = ctx;
  const currency = profile.currency;

  // Same read-model as GET /api/v1/me/summary, plus the lists this page renders.
  const [s, categories, recent, labelSuggestions] = await Promise.all([
    app.summaries.personal(ctx),
    app.personal.listCategories(ctx),
    app.personal.listExpenses(ctx, { limit: 8 }),
    app.personal.labels(ctx),
  ]);
  const { month: thisMonth, lastMonth, monthTotal, lastMonthTotal, overall, paidForHousehold, householdCurrency } = s;
  const byCategory = s.categories.filter((c) => c.spent > 0 || c.status);
  const sameCurrency = householdCurrency === currency;
  const hasAny = s.allTimeCount > 0;

  const budgetHint = overall.budget
    ? overall.pace === "over"
      ? `${formatMoney(-overall.remaining, currency)} over · ${overall.daysLeft} day${overall.daysLeft === 1 ? "" : "s"} left`
      : budgetLeftHint(overall, currency)
    : null;

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm text-muted-foreground">Your spending · {formatMonthLong(thisMonth)}</div>
          <h1 className="tnum mt-0.5 text-4xl font-semibold tracking-tight sm:text-5xl">
            <span className="sr-only">Your spending in {formatMonthLong(thisMonth)}: </span>
            {formatMoney(monthTotal, currency, { round: true })}
          </h1>
          {overall.budget ? (
            <div className="mt-3 max-w-md">
              <BudgetMeter status={overall} currency={currency} label="Monthly budget" />
              <div className="mt-1.5 flex flex-col items-start gap-1.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <span className="text-muted-foreground">{budgetHint}</span>
                <Badge variant={overall.pace === "over" ? "destructive" : "outline"} className="shrink-0">
                  <PaceLabel status={overall} className="font-normal text-inherit" /> · {Math.round(overall.ratio * 100)}% of {formatMoney(overall.budget, currency)}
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
      </div>

      {/* Never in a household: nothing paid for one, so no household tiles. After leaving, only while the
          month still has something paid for it, and named as the household you left. Without them a lone
          "Last month" tile in a three-column grid looked broken: it becomes a line instead. */}
      {householdCurrency !== null && !(s.householdLeft && paidForHousehold === 0) ? (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile label="Last month" value={formatMoney(lastMonthTotal, currency, { round: true })} hint={formatMonth(lastMonth)} />
          <>
            <StatTile
              label={s.householdLeft ? `Paid for ${s.householdName ?? "your old household"}` : "Paid for the household"}
              value={formatMoney(paidForHousehold, householdCurrency, { round: true })}
              hint={s.householdLeft ? `${formatMonth(thisMonth)} · you have left it` : `${formatMonth(thisMonth)} · shared things`}
            />
            <StatTile
              label="Total out of pocket"
              value={sameCurrency ? formatMoney(monthTotal + paidForHousehold, currency, { round: true }) : "—"}
              hint={sameCurrency ? "personal + household this month" : "ledgers use different currencies"}
              wideOnPhone
            />
          </>
      </div>
      ) : (
        <p className="-mt-2 text-sm text-muted-foreground">
          Last month ({formatMonth(lastMonth)}): <span className="tnum font-medium text-foreground">{formatMoney(lastMonthTotal, currency, { round: true })}</span>
        </p>
      )}

      {!hasAny ? (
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
                {byCategory.map(({ id, name, emoji, spent, count, status }) => {
                  const category = { id, name, emoji };
                  return (
                  <li key={category.id}>
                    <Link href={`/me/expenses?category=${category.id}&month=${thisMonth}`} className="-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-1 hover:bg-muted/60">
                      <ItemEmoji emoji={category.emoji} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm font-medium" title={category.name}>{category.name}</span>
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
                            <BudgetMeter status={status} currency={currency} label={`${name} budget`} size="sm" className="mt-1.5" decorative />
                            <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                              <PaceLabel status={status} />
                              <span className="tnum">
                                {status.remaining >= 0
                                  ? `${formatMoney(status.remaining, currency)} left`
                                  : `${formatMoney(-status.remaining, currency)} over`}
                              </span>
                            </div>
                          </>
                        ) : (
                          // No bar without a budget: every bar here reads as "share of a budget", so a
                          // spend-relative bar in the same stack would look like one (as on /me/categories).
                          <div className="mt-1 text-xs text-muted-foreground">
                            {count} expense{count === 1 ? "" : "s"} · no budget
                          </div>
                        )}
                      </div>
                    </Link>
                  </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Last 12 months" description="Your personal spend per month">
            <MonthlyChart data={s.series} currency={currency} currentMonth={thisMonth} />
          </SectionCard>

          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-base font-medium">Recent</h2>
              <Link href="/me/expenses" className="text-sm text-muted-foreground hover:text-foreground touch:-my-3 touch:inline-flex touch:min-h-11 touch:items-center">
                All personal expenses <ArrowRightIcon data-icon="inline-end" />
              </Link>
            </div>
            <PersonalExpenseList
              expenses={recent}
              categories={categories}
              labelSuggestions={labelSuggestions}
              currency={currency}
              timeZone={s.timeZone}
            />
          </section>
        </>
      )}
    </div>
  );
}

/** "₹4,111 left · ₹178 a day for the 23 days left, including today"; never "₹0 a day" while money is left. */
function budgetLeftHint(status: BudgetStatus, currency: string) {
  const left = `${formatMoney(status.remaining, currency)} left`;
  if (status.daysLeft === 0) return `${left} · last day`;
  const days = `the ${status.daysLeft + 1} days left, including today`;
  // Less than one whole unit a day: say what is left over the days instead of "₹0 a day".
  if (status.perDayLeft === 0) return `${left} for ${days}`;
  return `${left} · ${formatMoney(status.perDayLeft, currency)} a day for ${days}`;
}
