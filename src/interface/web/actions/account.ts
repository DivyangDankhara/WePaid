"use server";

import { redirect } from "next/navigation";
import type { ActionResult, DeleteAccountInput } from "@wepaid/core/application/validation";
import { app } from "@/interface/app";
import { toActionResult } from "@/interface/web/action-result";
import { requireUser } from "@/interface/web/session";

/** Delete your account; on success your sessions are gone, so you land signed out on the landing page. */
export async function deleteAccount(input: DeleteAccountInput): Promise<ActionResult> {
  const ctx = await requireUser();
  const res = await toActionResult(() => app.account.delete(ctx, input));
  if (!res.ok) return res;
  redirect("/?deleted=1");
}
