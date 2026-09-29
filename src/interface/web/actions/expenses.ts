"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult, ExpenseInput } from "@wepaid/core/application/validation";
import { app } from "@/interface/app";
import { toActionResult } from "@/interface/web/action-result";
import { requireMember } from "@/interface/web/session";

// Web transport only: resolve the caller from cookies, call the use case, refresh
// the router. The same use cases back /api/v1 for mobile clients.

export async function createExpense(input: ExpenseInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireMember();
  const res = await toActionResult(async () => ({ id: (await app.expenses.create(ctx, input)).id }));
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(async () => {
    await app.expenses.update(ctx, id, input);
  });
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function deleteExpense(id: string): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(() => app.expenses.delete(ctx, id));
  if (res.ok) revalidatePath("/", "layout");
  return res;
}
