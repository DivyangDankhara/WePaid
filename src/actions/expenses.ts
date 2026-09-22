"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { toMinor } from "@/lib/money";
import { requireMember } from "@/lib/session";
import { expenseInput, fail, zodFail, type ActionResult, type ExpenseInput } from "@/lib/validation";

/** Both the item and the paying member must belong to this household. */
async function validateRefs(householdId: string, itemId: string, paidByMemberId: string) {
  const [item, payer] = await Promise.all([
    db.query.items.findFirst({
      where: and(eq(schema.items.id, itemId), eq(schema.items.householdId, householdId)),
    }),
    db.query.members.findFirst({
      where: and(
        eq(schema.members.id, paidByMemberId),
        eq(schema.members.householdId, householdId),
        isNull(schema.members.leftAt),
      ),
    }),
  ]);
  if (!item) return fail("That item is not in your household", { itemId: ["Pick an item"] });
  if (item.isArchived) return fail("That item is archived — unarchive it first", { itemId: ["Item is archived"] });
  if (!payer) return fail("That member is not in your household", { paidByMemberId: ["Pick a member"] });
  return null;
}

export async function createExpense(input: ExpenseInput): Promise<ActionResult<{ id: string }>> {
  const { householdId, household, member } = await requireMember();
  const parsed = expenseInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { itemId, paidByMemberId, amount, date, label, note } = parsed.data;

  const refError = await validateRefs(householdId, itemId, paidByMemberId);
  if (refError) return refError;

  const amountMinor = toMinor(amount, household.currency);
  if (amountMinor === null || amountMinor <= 0) return fail("Enter an amount above zero", { amount: ["Enter an amount above zero"] });

  const [row] = await db
    .insert(schema.expenses)
    .values({
      householdId,
      itemId,
      paidByMemberId,
      amountMinor,
      date,
      label: label || null,
      note: note || null,
      createdByMemberId: member.id,
    })
    .returning({ id: schema.expenses.id });

  revalidatePath("/", "layout");
  return { ok: true, data: { id: row.id } };
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<ActionResult> {
  const { householdId, household } = await requireMember();
  const existing = await db.query.expenses.findFirst({
    where: and(eq(schema.expenses.id, id), eq(schema.expenses.householdId, householdId)),
  });
  if (!existing) return fail("Expense not found");

  const parsed = expenseInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { itemId, paidByMemberId, amount, date, label, note } = parsed.data;

  const refError = await validateRefs(householdId, itemId, paidByMemberId);
  if (refError) return refError;

  const amountMinor = toMinor(amount, household.currency);
  if (amountMinor === null || amountMinor <= 0) return fail("Enter an amount above zero", { amount: ["Enter an amount above zero"] });

  await db
    .update(schema.expenses)
    .set({ itemId, paidByMemberId, amountMinor, date, label: label || null, note: note || null })
    .where(eq(schema.expenses.id, id));

  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function deleteExpense(id: string): Promise<ActionResult> {
  const { householdId } = await requireMember();
  const deleted = await db
    .delete(schema.expenses)
    .where(and(eq(schema.expenses.id, id), eq(schema.expenses.householdId, householdId)))
    .returning({ id: schema.expenses.id });
  if (deleted.length === 0) return fail("Expense not found");
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
