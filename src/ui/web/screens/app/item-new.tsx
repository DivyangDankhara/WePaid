import type { Metadata } from "next";
import { ItemForm } from "@/ui/web/components/app/item-form";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { requireMember } from "@/interface/web/session";

export const metadata: Metadata = { title: "Add item" };

export default async function NewItemPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { household } = await requireMember();
  // Came from "Add expense" with no items yet: after saving, carry on to the expense.
  const then = (await searchParams).next === "expense" ? "expense" : undefined;
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 py-4">
      <PageHeader
        title="Add an item"
        description={
          then ? "Expenses belong to an item — a car, the kitchen, an appliance. Add it, then the expense." : "Something the household shares and spends on."
        }
      />
      <ItemForm currency={household.currency} then={then} />
    </div>
  );
}
