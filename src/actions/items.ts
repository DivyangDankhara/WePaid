"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { toMinor } from "@/lib/money";
import { requireMember } from "@/lib/session";
import { fail, itemInput, zodFail, type ActionResult, type ItemInput } from "@/lib/validation";

function toRow(data: ReturnType<typeof itemInput.parse>, currency: string) {
  return {
    name: data.name,
    category: data.category,
    emoji: data.emoji,
    purchasePriceMinor: data.purchasePrice ? toMinor(data.purchasePrice, currency) : null,
    purchaseDate: data.purchaseDate || null,
    notes: data.notes || null,
  };
}

async function ownedItem(id: string, householdId: string) {
  return db.query.items.findFirst({
    where: and(eq(schema.items.id, id), eq(schema.items.householdId, householdId)),
  });
}

export async function createItem(input: ItemInput): Promise<ActionResult<{ id: string }>> {
  const { householdId, household } = await requireMember();
  const parsed = itemInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  const [row] = await db
    .insert(schema.items)
    .values({ householdId, ...toRow(parsed.data, household.currency) })
    .returning({ id: schema.items.id });

  revalidatePath("/", "layout");
  redirect(`/items/${row.id}`);
}

export async function updateItem(id: string, input: ItemInput): Promise<ActionResult> {
  const { householdId, household } = await requireMember();
  if (!(await ownedItem(id, householdId))) return fail("Item not found");
  const parsed = itemInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  await db.update(schema.items).set(toRow(parsed.data, household.currency)).where(eq(schema.items.id, id));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function setItemArchived(id: string, archived: boolean): Promise<ActionResult> {
  const { householdId } = await requireMember();
  if (!(await ownedItem(id, householdId))) return fail("Item not found");
  await db.update(schema.items).set({ isArchived: archived }).where(eq(schema.items.id, id));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/** Hard delete is only allowed for items with no expenses — archive otherwise. */
export async function deleteItem(id: string): Promise<ActionResult> {
  const { householdId } = await requireMember();
  if (!(await ownedItem(id, householdId))) return fail("Item not found");
  const [{ n }] = await db.select({ n: count() }).from(schema.expenses).where(eq(schema.expenses.itemId, id));
  if (n > 0) return fail("This item has expenses — archive it instead");
  await db.delete(schema.items).where(eq(schema.items.id, id));
  revalidatePath("/", "layout");
  redirect("/items");
}
