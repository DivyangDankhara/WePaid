import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlusIcon, ReceiptTextIcon } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { ExpenseFilters } from "@/components/app/expense-filters";
import { ExpenseList } from "@/components/app/expense-list";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { monthKey } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import {
  getActiveMembers,
  getAllMembers,
  getExpenseRows,
  getExpenses,
  getHouseholdLabels,
  getItems,
  getLabelSuggestionsByItem,
} from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: "Expenses" };

const PAGE = 100;

type Search = { item?: string; member?: string; month?: string; label?: string; q?: string; page?: string };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { householdId, household, member } = await requireMember();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const filters = {
    itemId: sp.item || undefined,
    memberId: sp.member || undefined,
    month: /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month : undefined,
    label: sp.label || undefined,
    q: sp.q || undefined,
  };

  const [members, allMembers, items, rows, labels, expenses] = await Promise.all([
    getActiveMembers(householdId),
    getAllMembers(householdId),
    getItems(householdId, { includeArchived: true }),
    getExpenseRows(householdId),
    getHouseholdLabels(householdId),
    getExpenses(householdId, { ...filters, limit: PAGE + 1, offset: (page - 1) * PAGE }),
  ]);
  const activeItems = items.filter((i) => !i.isArchived);
  const labelSuggestions = await getLabelSuggestionsByItem(householdId, activeItems);

  const months = [...new Set(rows.map((r) => monthKey(r.date)))].sort().reverse();
  const hasMore = expenses.length > PAGE;
  const pageRows = expenses.slice(0, PAGE);

  // Total of everything matching the filter (not just this page).
  const filteredTotal = rows
    .filter((r) => !filters.itemId || r.itemId === filters.itemId)
    .filter((r) => !filters.memberId || r.paidByMemberId === filters.memberId)
    .filter((r) => !filters.month || monthKey(r.date) === filters.month)
    .filter((r) => !filters.label || r.label === filters.label)
    .filter((r) => !filters.q || (r.label ?? "").toLowerCase().includes(filters.q.toLowerCase()))
    .reduce((s, r) => s + r.amountMinor, 0);
  const anyFilter = Object.values(filters).some(Boolean);

  const pageHref = (p: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v && k !== "page") next.set(k, v);
    if (p > 1) next.set("page", String(p));
    const qs = next.toString();
    return `/expenses${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader
        title="Expenses"
        description={
          rows.length
            ? `${anyFilter ? "Matching" : "All time"}: ${formatMoney(filteredTotal, household.currency)}`
            : "Everything the household has spent, in one list."
        }
        actions={
          <Button render={<Link href="/expenses/new" />}>
            <PlusIcon data-icon="inline-start" /> Add
          </Button>
        }
      />

      {rows.length > 0 ? (
        <Suspense>
          <ExpenseFilters items={items} members={allMembers} months={months} labels={labels} />
        </Suspense>
      ) : null}

      {pageRows.length === 0 ? (
        <EmptyState
          icon={<ReceiptTextIcon />}
          title={anyFilter ? "Nothing matches" : "No expenses yet"}
          description={anyFilter ? "Try loosening a filter." : "Record the first one and it will show up here."}
          action={
            anyFilter ? (
              <Button variant="outline" render={<Link href="/expenses" />}>
                Clear filters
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
