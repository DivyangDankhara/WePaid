"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult, CategoryInput, PersonalBudgetInput, PersonalExpenseInput } from "@wepaid/core/application/validation";
import { app } from "@/interface/app";
import { toActionResult } from "@/interface/web/action-result";
import { requirePersonal } from "@/interface/web/session";

const revalidate = () => revalidatePath("/me", "layout");

export async function createPersonalExpense(input: PersonalExpenseInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await requirePersonal();
  const res = await toActionResult(async () => ({ id: (await app.personal.createExpense(ctx, input)).id }));
  if (res.ok) revalidate();
  return res;
}

export async function updatePersonalExpense(id: string, input: PersonalExpenseInput): Promise<ActionResult> {
  const ctx = await requirePersonal();
  const res = await toActionResult(async () => {
    await app.personal.updateExpense(ctx, id, input);
  });
  if (res.ok) revalidate();
  return res;
}

export async function deletePersonalExpense(id: string): Promise<ActionResult> {
  const ctx = await requirePersonal();
  const res = await toActionResult(() => app.personal.deleteExpense(ctx, id));
  if (res.ok) revalidate();
  return res;
}

export async function createCategory(input: CategoryInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await requirePersonal();
  const res = await toActionResult(async () => ({ id: (await app.personal.createCategory(ctx, input)).id }));
  if (res.ok) revalidate();
  return res;
}

export async function updateCategory(id: string, input: CategoryInput): Promise<ActionResult> {
  const ctx = await requirePersonal();
  const res = await toActionResult(async () => {
    await app.personal.updateCategory(ctx, id, input);
  });
  if (res.ok) revalidate();
  return res;
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<ActionResult> {
  const ctx = await requirePersonal();
  const res = await toActionResult(async () => {
    await app.personal.setCategoryArchived(ctx, id, archived);
  });
  if (res.ok) revalidate();
  return res;
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  const ctx = await requirePersonal();
  const res = await toActionResult(() => app.personal.deleteCategory(ctx, id));
  if (res.ok) revalidate();
  return res;
}

export async function updatePersonalBudget(input: PersonalBudgetInput): Promise<ActionResult> {
  const ctx = await requirePersonal();
  const res = await toActionResult(async () => {
    await app.personal.updateBudget(ctx, input);
  });
  if (res.ok) revalidate();
  return res;
}

/** The device's time zone, so "today" in your own ledger is yours when you are in no household. */
export async function rememberTimeZone(zone: string): Promise<void> {
  const ctx = await requirePersonal();
  await app.personal.rememberTimeZone(ctx, zone);
}
