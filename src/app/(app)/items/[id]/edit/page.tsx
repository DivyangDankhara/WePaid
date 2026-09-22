import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ItemDangerZone } from "@/components/app/item-danger-zone";
import { ItemForm } from "@/components/app/item-form";
import { PageHeader } from "@/components/app/page-header";
import { getItem } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { householdId } = await requireMember();
  const item = await getItem((await params).id, householdId);
  if (!item) notFound();
  return { title: `Edit ${item.name}` };
}

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { householdId, household } = await requireMember();
  const { id } = await params;
  const item = await getItem(id, householdId);
  if (!item) notFound();
  const [{ n }] = await db.select({ n: count() }).from(schema.expenses).where(eq(schema.expenses.itemId, id));

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 py-4">
      <PageHeader title={`Edit ${item.name}`} />
      <ItemForm item={item} currency={household.currency} redirectTo={`/items/${item.id}`} />
      <ItemDangerZone itemId={item.id} name={item.name} isArchived={item.isArchived} expenseCount={n} />
    </div>
  );
}
