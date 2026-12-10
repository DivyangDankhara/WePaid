import type { Metadata } from "next";
import Link from "next/link";
import { BoxesIcon, PlusIcon } from "lucide-react";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { ExpenseForm } from "@/ui/web/components/app/expense-form";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { LedgerSwitch } from "@/ui/web/components/personal/ledger-switch";
import { carriedEntry } from "@/ui/web/lib/carried-entry";
import { openerPath } from "@/ui/web/lib/opener-path";
import { Button } from "@/ui/web/components/ui/button";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

export const metadata: Metadata = { title: "Add expense" };

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ item?: string; amount?: string; date?: string; label?: string }> }) {
  const ctx = await requireMember();
  const { household, member } = ctx;
  const params = await searchParams;
  const { item: defaultItemId } = params;
  const carried = carriedEntry(params);

  // Most recently used first — at the pump you want the car chip under your thumb.
  const [members, ordered, labels] = await Promise.all([app.household.listMembers(ctx), app.items.listByRecency(ctx), app.expenses.labels(ctx)]);
  const items = ordered;
  const labelSuggestions = labels.byItem;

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
            // Straight back here with the new item picked once it is saved.
            <Button render={<Link href="/items/new?next=expense" />}>
              <PlusIcon data-icon="inline-start" /> Add an item
            </Button>
          }
        />
      ) : (
        <ExpenseForm
          timeZone={household.timeZone}
          items={ordered}
          members={members}
          labelSuggestions={labelSuggestions}
          currency={household.currency}
          currentMemberId={member.id}
          defaultAmount={carried.amount}
          defaultDate={carried.date}
          defaultLabel={carried.label}
          defaultItemId={defaultItemId && items.some((i) => i.id === defaultItemId) ? defaultItemId : undefined}
          redirectTo={defaultItemId ? `/items/${defaultItemId}` : await openerPath(["/home", "/expenses", "/people"], "/home")}
        />
      )}
    </div>
  );
}
