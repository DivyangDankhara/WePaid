import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlusIcon, WalletIcon } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { PersonalExpenseList } from "@/components/personal/personal-expense-list";
import { PersonalFilters } from "@/components/personal/personal-filters";
import { Button } from "@/components/ui/button";
import { monthKey } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import {
  getPersonalCategories,
  getPersonalExpenseRows,
  getPersonalExpenses,
  getPersonalLabelSuggestions,
  requirePersonal,
} from "@/lib/personal-queries";

export const metadata: Metadata = { title: "My expenses" };

const PAGE = 100;
type Search = { category?: string; month?: string; q?: string; page?: string };

export default async function PersonalExpensesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { userId, profile } = await requirePersonal();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const filters = {
    categoryId: sp.category || undefined,
    month: /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month : undefined,
    q: sp.q || undefined,
  };

  const [categories, rows, labelSuggestions, expenses] = await Promise.all([
    getPersonalCategories(userId, { includeArchived: true }),
    getPersonalExpenseRows(userId),
    getPersonalLabelSuggestions(userId),
    getPersonalExpenses(userId, { ...filters, limit: PAGE + 1, offset: (page - 1) * PAGE }),
  ]);
  const active = categories.filter((c) => !c.isArchived);
  const months = [...new Set(rows.map((r) => monthKey(r.date)))].sort().reverse();
  const hasMore = expenses.length > PAGE;
  const pageRows = expenses.slice(0, PAGE);
  const anyFilter = Object.values(filters).some(Boolean);

  const filteredTotal = rows
    .filter((r) => !filters.categoryId || r.categoryId === filters.categoryId)
    .filter((r) => !filters.month || monthKey(r.date) === filters.month)
    .filter((r) => !filters.q || (r.label ?? "").toLowerCase().includes(filters.q.toLowerCase()))
    .reduce((s, r) => s + r.amountMinor, 0);

  const pageHref = (p: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v && k !== "page") next.set(k, v);
    if (p > 1) next.set("page", String(p));
    const qs = next.toString();
    return `/me/expenses${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader
        title="My expenses"
        description={rows.length ? `${anyFilter ? "Matching" : "All time"}: ${formatMoney(filteredTotal, profile.currency)}` : "Only you can see these."}
        actions={
          <Button render={<Link href="/me/expenses/new" />}>
            <PlusIcon data-icon="inline-start" /> Add
          </Button>
        }
      />
      {rows.length > 0 ? (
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
          <PersonalExpenseList expenses={pageRows} categories={active} labelSuggestions={labelSuggestions} currency={profile.currency} />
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
