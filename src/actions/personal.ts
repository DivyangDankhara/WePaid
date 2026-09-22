"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { toMinor } from "@/lib/money";
import { getPersonalCategory, requirePersonal } from "@/lib/personal-queries";
import {
  categoryInput,
  fail,
  personalBudgetInput,
  personalExpenseInput,
  zodFail,
  type ActionResult,
  type CategoryInput,
  type PersonalBudgetInput,
  type PersonalExpenseInput,
} from "@/lib/validation";

const revalidate = () => revalidatePath("/me", "layout");

// --- Expenses -------------------------------------------------------------------

export async function createPersonalExpense(input: PersonalExpenseInput): Promise<ActionResult<{ id: string }>> {
  const { userId, profile } = await requirePersonal();
  const parsed = personalExpenseInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { categoryId, amount, date, label, note } = parsed.data;

  const category = await getPersonalCategory(categoryId, userId);
  if (!category) return fail("Pick one of your categories", { categoryId: ["Pick a category"] });
  if (category.isArchived) return fail("That category is archived", { categoryId: ["Category is archived"] });

  const amountMinor = toMinor(amount, profile.currency);
  if (amountMinor === null || amountMinor <= 0) return fail("Enter an amount above zero", { amount: ["Enter an amount above zero"] });

  const [row] = await db
    .insert(schema.personalExpenses)
    .values({ userId, categoryId, amountMinor, date, label: label || null, note: note || null })
    .returning({ id: schema.personalExpenses.id });
  revalidate();
  return { ok: true, data: { id: row.id } };
}

export async function updatePersonalExpense(id: string, input: PersonalExpenseInput): Promise<ActionResult> {
  const { userId, profile } = await requirePersonal();
  const existing = await db.query.personalExpenses.findFirst({
    where: and(eq(schema.personalExpenses.id, id), eq(schema.personalExpenses.userId, userId)),
  });
  if (!existing) return fail("Expense not found");

  const parsed = personalExpenseInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { categoryId, amount, date, label, note } = parsed.data;

  const category = await getPersonalCategory(categoryId, userId);
  if (!category) return fail("Pick one of your categories", { categoryId: ["Pick a category"] });

  const amountMinor = toMinor(amount, profile.currency);
  if (amountMinor === null || amountMinor <= 0) return fail("Enter an amount above zero", { amount: ["Enter an amount above zero"] });

  await db
    .update(schema.personalExpenses)
    .set({ categoryId, amountMinor, date, label: label || null, note: note || null })
    .where(eq(schema.personalExpenses.id, id));
  revalidate();
  return { ok: true, data: undefined };
}

export async function deletePersonalExpense(id: string): Promise<ActionResult> {
  const { userId } = await requirePersonal();
  const deleted = await db
    .delete(schema.personalExpenses)
    .where(and(eq(schema.personalExpenses.id, id), eq(schema.personalExpenses.userId, userId)))
    .returning({ id: schema.personalExpenses.id });
  if (deleted.length === 0) return fail("Expense not found");
  revalidate();
  return { ok: true, data: undefined };
}

// --- Categories -------------------------------------------------------------------

function toCategoryRow(data: ReturnType<typeof categoryInput.parse>, currency: string) {
  return {
    name: data.name,
    emoji: data.emoji,
    monthlyBudgetMinor: data.monthlyBudget ? toMinor(data.monthlyBudget, currency) || null : null,
  };
}

export async function createCategory(input: CategoryInput): Promise<ActionResult<{ id: string }>> {
  const { userId, profile } = await requirePersonal();
  const parsed = categoryInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const [{ n }] = await db.select({ n: count() }).from(schema.personalCategories).where(eq(schema.personalCategories.userId, userId));
  const [row] = await db
    .insert(schema.personalCategories)
    .values({ userId, sortOrder: n, ...toCategoryRow(parsed.data, profile.currency) })
    .returning({ id: schema.personalCategories.id });
  revalidate();
  return { ok: true, data: { id: row.id } };
}

export async function updateCategory(id: string, input: CategoryInput): Promise<ActionResult> {
  const { userId, profile } = await requirePersonal();
  if (!(await getPersonalCategory(id, userId))) return fail("Category not found");
  const parsed = categoryInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  await db.update(schema.personalCategories).set(toCategoryRow(parsed.data, profile.currency)).where(eq(schema.personalCategories.id, id));
  revalidate();
  return { ok: true, data: undefined };
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<ActionResult> {
  const { userId } = await requirePersonal();
  if (!(await getPersonalCategory(id, userId))) return fail("Category not found");
  await db.update(schema.personalCategories).set({ isArchived: archived }).where(eq(schema.personalCategories.id, id));
  revalidate();
  return { ok: true, data: undefined };
}

/** Hard delete only when unused — otherwise archive. */
export async function deleteCategory(id: string): Promise<ActionResult> {
  const { userId } = await requirePersonal();
  if (!(await getPersonalCategory(id, userId))) return fail("Category not found");
  const [{ n }] = await db.select({ n: count() }).from(schema.personalExpenses).where(eq(schema.personalExpenses.categoryId, id));
  if (n > 0) return fail("This category has expenses — archive it instead");
  await db.delete(schema.personalCategories).where(eq(schema.personalCategories.id, id));
  revalidate();
  return { ok: true, data: undefined };
}

// --- Budget & currency ---------------------------------------------------------------

export async function updatePersonalBudget(input: PersonalBudgetInput): Promise<ActionResult> {
  const { userId } = await requirePersonal();
  const parsed = personalBudgetInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const monthlyBudgetMinor = parsed.data.monthlyBudget ? toMinor(parsed.data.monthlyBudget, parsed.data.currency) || null : null;
  await db
    .update(schema.personalProfiles)
    .set({ monthlyBudgetMinor, currency: parsed.data.currency })
    .where(eq(schema.personalProfiles.userId, userId));
  revalidate();
  return { ok: true, data: undefined };
}
