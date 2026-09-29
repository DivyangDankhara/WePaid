"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult, ItemInput } from "@wepaid/core/application/validation";
import { app } from "@/interface/app";
import { toActionResult } from "@/interface/web/action-result";
import { requireMember } from "@/interface/web/session";

/** Redirects to the new item — or, with `then: "expense"`, on to adding an expense for it. */
export async function createItem(input: ItemInput, then?: "expense"): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireMember();
  const res = await toActionResult(async () => ({ id: (await app.items.create(ctx, input)).id }));
  if (!res.ok) return res;
  revalidatePath("/", "layout");
  redirect(then === "expense" ? `/expenses/new?item=${res.data.id}` : `/items/${res.data.id}`);
}

export async function updateItem(id: string, input: ItemInput): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(async () => {
    await app.items.update(ctx, id, input);
  });
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function setItemArchived(id: string, archived: boolean): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(async () => {
    await app.items.setArchived(ctx, id, archived);
  });
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function deleteItem(id: string): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(() => app.items.delete(ctx, id));
  if (!res.ok) return res;
  revalidatePath("/", "layout");
  // Replace, so Back doesn't return to the deleted item's edit page (a 404).
  redirect("/items", "replace");
}
