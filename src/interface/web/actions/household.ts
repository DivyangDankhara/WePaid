"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult, HouseholdInput, ProfileInput } from "@/application/validation";
import { app } from "@/interface/app";
import { toActionResult } from "@/interface/web/action-result";
import { requireMember, requireUser } from "@/interface/web/session";

export async function createHousehold(input: HouseholdInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const res = await toActionResult(async () => ({ id: (await app.household.create(user, input)).household.id }));
  if (!res.ok) return res;
  revalidatePath("/", "layout");
  redirect("/home");
}

export async function joinHousehold(input: { code: string }): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const res = await toActionResult(async () => ({ id: (await app.household.join(user, input)).household.id }));
  if (!res.ok) return res;
  revalidatePath("/", "layout");
  redirect("/home");
}

export async function updateHousehold(input: HouseholdInput): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(async () => {
    await app.household.update(ctx, input);
  });
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function regenerateInviteCode(): Promise<ActionResult<{ code: string }>> {
  const ctx = await requireMember();
  const res = await toActionResult(async () => ({ code: await app.household.regenerateInviteCode(ctx) }));
  if (res.ok) revalidatePath("/settings");
  return res;
}

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(async () => {
    await app.household.updateProfile(ctx, input);
  });
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function removeMember(memberId: string): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(() => app.household.removeMember(ctx, memberId));
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function transferOwnership(memberId: string): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(() => app.household.transferOwnership(ctx, memberId));
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function leaveHousehold(): Promise<ActionResult> {
  const ctx = await requireMember();
  const res = await toActionResult(() => app.household.leave(ctx));
  if (!res.ok) return res;
  revalidatePath("/", "layout");
  redirect("/onboarding");
}
