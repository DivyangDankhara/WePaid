import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon, ArrowRightIcon, PlusIcon, ReceiptTextIcon } from "lucide-react";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { ExpenseFilters } from "@/ui/web/components/app/expense-filters";
import { ExpenseList } from "@/ui/web/components/app/expense-list";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { Button } from "@/ui/web/components/ui/button";
import { isValidMonthKey } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

export const metadata: Metadata = { title: "Expenses" };

const PAGE = 100;

type Search = { item?: string; member?: string; month?: string; year?: string; label?: string; q?: string; page?: string };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requireMember();
  const { household, member } = ctx;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const filters = {
    itemId: sp.item || undefined,
    memberId: sp.member || undefined,
    month: sp.month && isValidMonthKey(sp.month) ? sp.month : undefined,
    year: sp.year && /^\d{4}$/.test(sp.year) && !sp.month ? sp.year : undefined,
    label: sp.label || undefined,
    q: sp.q || undefined,
  };

  const [members, allMembers, items, months, labels, expenses, matching, everything] = await Promise.all([
    app.household.listMembers(ctx),
    app.household.listMembersIncludingFormer(ctx),
    app.items.list(ctx, { includeArchived: true }),
    app.expenses.months(ctx),
    app.expenses.labels(ctx),
    app.expenses.list(ctx, { ...filters, limit: PAGE + 1, offset: (page - 1) * PAGE }),
    app.expenses.aggregate(ctx, filters), // same conditions as the list, so the header never disagrees with it
    app.expenses.aggregate(ctx),
  ]);
  const activeItems = items.filter((i) => !i.isArchived);
  const labelSuggestions = labels.byItem;
  const hasMore = expenses.length > PAGE;
  const pageRows = expenses.slice(0, PAGE);
  // A day can run across two pages: its header shows the whole day's total, not just this page's rows.
  const dayTotals = await app.expenses.dayTotals(ctx, filters, pageRows.map((e) => e.date));
  const filteredTotal = matching.total;
  const anyFilter = Object.values(filters).some(Boolean);
  // The filter UI only needs names — never ship other members' emails to the browser.
  const filterMembers = allMembers.map((m) => ({ id: m.id, displayName: m.id === member.id ? "You" : m.displayName, former: !!m.leftAt }));

  const pageHref = (p: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v && k !== "page") next.set(k, v);
    if (p > 1) next.set("page", String(p));
    const qs = next.toString();
    return `/expenses${qs ? `?${qs}` : ""}`;
  };
  // Past the last page (a bookmark, or rows deleted since): go to the first page
  // rather than show "Nothing matches" under a non-zero total.
  if (page > 1 && pageRows.length === 0) redirect(pageHref(1));

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader
        title="Expenses"
        description={
          everything.count
            ? `${anyFilter ? (filters.year && Object.values({ ...filters, year: undefined }).every((v) => !v) ? filters.year : "Matching") : "All time"}: ${formatMoney(filteredTotal, household.currency)}`
            : "Everything the household has spent, in one list."
        }
      />

      {everything.count > 0 ? (
        <Suspense>
          <ExpenseFilters items={items} members={filterMembers} months={months} labels={labels.all} />
        </Suspense>
      ) : null}

      {pageRows.length === 0 ? (
        <EmptyState
          icon={<ReceiptTextIcon />}
          title={anyFilter ? "Nothing matches" : "No expenses yet"}
          description={
            anyFilter
              ? "Try loosening a filter."
              : activeItems.length === 0
                ? "Every expense belongs to an item — a car, the kitchen, an appliance. Add one first."
                : "Record the first one and it will show up here."
          }
          action={
            anyFilter ? (
              <Button variant="outline" render={<Link href="/expenses" />}>
                Clear filters
              </Button>
            ) : activeItems.length === 0 ? (
              // No items yet: go straight to adding one, then on to the expense.
              <Button render={<Link href="/items/new?next=expense" />}>
                <PlusIcon data-icon="inline-start" /> Add your first item
              </Button>
            ) : (
              <Button render={<Link href="/expenses/new" />}>
                <PlusIcon data-icon="inline-start" /> Add expense
              </Button>
            )
          }
        />
      ) : (
        <>
          <ExpenseList
            expenses={pageRows}
            items={activeItems}
            members={members}
            labelSuggestions={labelSuggestions}
            currency={household.currency}
            currentMemberId={member.id}
            timeZone={household.timeZone}
            dayTotals={dayTotals}
          />
          {page > 1 || hasMore ? (
            <nav aria-label="Pages" className="flex items-center justify-between text-sm">
              {page > 1 ? (
                <Button variant="outline" size="sm" render={<Link href={pageHref(page - 1)} />}>
                  <ArrowLeftIcon data-icon="inline-start" /> Newer
                </Button>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">Page {page}</span>
              {hasMore ? (
                <Button variant="outline" size="sm" render={<Link href={pageHref(page + 1)} />}>
                  Older <ArrowRightIcon data-icon="inline-end" />
                </Button>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
