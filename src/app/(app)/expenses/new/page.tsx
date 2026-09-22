import type { Metadata } from "next";
import Link from "next/link";
import { BoxesIcon, PlusIcon } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { ExpenseForm } from "@/components/app/expense-form";
import { PageHeader } from "@/components/app/page-header";
import { LedgerSwitch } from "@/components/personal/ledger-switch";
import { Button } from "@/components/ui/button";
import { getActiveMembers, getItemRecency, getItems, getLabelSuggestionsByItem } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: "Add expense" };

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const { householdId, household, member } = await requireMember();
  const { item: defaultItemId } = await searchParams;

  const [members, items, recency] = await Promise.all([
    getActiveMembers(householdId),
    getItems(householdId),
    getItemRecency(householdId),
  ]);
  const labelSuggestions = await getLabelSuggestionsByItem(householdId, items);

  // Most recently used first — at the pump you want the car chip under your thumb.
  const ordered = [...items].sort(
    (a, b) => (recency.get(b.id) ?? 0) - (recency.get(a.id) ?? 0) || a.name.localeCompare(b.name),
  );

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 py-4">
      <PageHeader
        title="Add expense"
        description="Tag it to the thing it was for and who paid."
        actions={<LedgerSwitch current="household" />}
      />
      {items.length === 0 ? (
        <EmptyState
          icon={<BoxesIcon />}
          title="Add an item first"
          description="Every expense belongs to a household item — a car, the kitchen, an appliance."
          action={
            <Button render={<Link href="/items/new" />}>
              <PlusIcon data-icon="inline-start" /> Add an item
            </Button>
          }
        />
      ) : (
        <ExpenseForm
          items={ordered}
          members={members}
          labelSuggestions={labelSuggestions}
          currency={household.currency}
          currentMemberId={member.id}
          defaultItemId={defaultItemId && items.some((i) => i.id === defaultItemId) ? defaultItemId : undefined}
          redirectTo={defaultItemId ? `/items/${defaultItemId}` : "/home"}
        />
      )}
    </div>
  );
}
