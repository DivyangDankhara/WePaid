import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemDangerZone } from "@/ui/web/components/app/item-danger-zone";
import { ItemForm } from "@/ui/web/components/app/item-form";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const ctx = await requireMember();
  const item = await app.items.get(ctx, (await params).id).catch(() => null);
  if (!item) notFound();
  return { title: `Edit ${item.name}` };
}

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireMember();
  const { household } = ctx;
  const { id } = await params;
  const item = await app.items.get(ctx, id).catch(() => null);
  if (!item) notFound();
  const n = await app.items.countExpenses(ctx, id);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 py-4">
      <PageHeader title={`Edit ${item.name}`} />
      <ItemForm item={item} currency={household.currency} redirectTo={`/items/${item.id}`} />
      <ItemDangerZone itemId={item.id} name={item.name} isArchived={item.isArchived} expenseCount={n} />
    </div>
  );
}
