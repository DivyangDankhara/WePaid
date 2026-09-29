import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PlusIcon, WalletIcon } from "lucide-react";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { PersonalExpenseList } from "@/ui/web/components/personal/personal-expense-list";
import { PersonalFilters } from "@/ui/web/components/personal/personal-filters";
import { Button } from "@/ui/web/components/ui/button";
import { isValidMonthKey } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import { app } from "@/interface/app";
import { requirePersonal } from "@/interface/web/session";

export const metadata: Metadata = { title: "My expenses" };

const PAGE = 100;
type Search = { category?: string; month?: string; q?: string; page?: string };

export default async function PersonalExpensesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requirePersonal();
  const { profile } = ctx;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const filters = {
    categoryId: sp.category || undefined,
    month: sp.month && isValidMonthKey(sp.month) ? sp.month : undefined,
    q: sp.q || undefined,
  };

  const [categories, months, labelSuggestions, expenses, matching, everything] = await Promise.all([
    app.personal.listCategories(ctx, { includeArchived: true }),
    app.personal.months(ctx),
    app.personal.labels(ctx),
    app.personal.listExpenses(ctx, { ...filters, limit: PAGE + 1, offset: (page - 1) * PAGE }),
    app.personal.aggregate(ctx, filters),
    app.personal.aggregate(ctx),
  ]);
  const active = categories.filter((c) => !c.isArchived);
  const hasMore = expenses.length > PAGE;
  const pageRows = expenses.slice(0, PAGE);
  const anyFilter = Object.values(filters).some(Boolean);
  const filteredTotal = matching.total;

  const pageHref = (p: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v && k !== "page") next.set(k, v);
    if (p > 1) next.set("page", String(p));
    const qs = next.toString();
    return `/me/expenses${qs ? `?${qs}` : ""}`;
  };
  // Past the last page (a bookmark, or rows deleted since): go to the first page
  // rather than show "Nothing matches" under a non-zero total.
  if (page > 1 && pageRows.length === 0) redirect(pageHref(1));

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader
        title="My expenses"
        description={everything.count ? `${anyFilter ? "Matching" : "All time"}: ${formatMoney(filteredTotal, profile.currency)}` : "Only you can see these."}
        actions={
          <Button render={<Link href="/me/expenses/new" />}>
            <PlusIcon data-icon="inline-start" /> Add
          </Button>
        }
      />
      {everything.count > 0 ? (
        <Suspense>
          <PersonalFilters categories={categories} months={months} />
        </Suspense>
      ) : null}
      {pageRows.length === 0 ? (
        <EmptyState
          icon={<WalletIcon />}
          title={anyFilter ? "Nothing matches" : "No personal expenses yet"}
          description={anyFilter ? "Try loosening a filter." : "Record the first one and it will show up here."}
          action={
            anyFilter ? (
              <Button variant="outline" render={<Link href="/me/expenses" />}>
                Clear filters
              </Button>
            ) : (
              <Button render={<Link href="/me/expenses/new" />}>
                <PlusIcon data-icon="inline-start" /> Add expense
              </Button>
            )
          }
        />
      ) : (
        <>
          <PersonalExpenseList
            expenses={pageRows}
            categories={active}
            labelSuggestions={labelSuggestions}
            currency={profile.currency}
            timeZone={ctx.household.timeZone}
          />
          {page > 1 || hasMore ? (
            <div className="flex items-center justify-between text-sm">
              {page > 1 ? (
                <Button variant="outline" size="sm" render={<Link href={pageHref(page - 1)} />}>
                  ← Newer
                </Button>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">Page {page}</span>
              {hasMore ? (
                <Button variant="outline" size="sm" render={<Link href={pageHref(page + 1)} />}>
                  Older →
                </Button>
              ) : (
                <span />
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
