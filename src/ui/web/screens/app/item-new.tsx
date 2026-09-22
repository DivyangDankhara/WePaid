import type { Metadata } from "next";
import { ItemForm } from "@/ui/web/components/app/item-form";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { requireMember } from "@/interface/web/session";

export const metadata: Metadata = { title: "Add item" };

export default async function NewItemPage() {
  const { household } = await requireMember();
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 py-4">
      <PageHeader title="Add an item" description="Something the household shares and spends on." />
      <ItemForm currency={household.currency} />
    </div>
  );
}
