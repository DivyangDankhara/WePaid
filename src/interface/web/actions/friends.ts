"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult, FriendRequestInput, GroupInput, SettlementInput, SharedExpenseInput } from "@wepaid/core/application/validation";
import { app } from "@/interface/app";
import { toActionResult } from "@/interface/web/action-result";
import { requireUser } from "@/interface/web/session";

/** Friends, groups and shared expenses all feed the same screens. */
const revalidate = () => revalidatePath("/friends", "layout");

// --- Friendships -----------------------------------------------------------------

export async function sendFriendRequest(input: FriendRequestInput): Promise<ActionResult<{ status: "sent" | "accepted" }>> {
  const ctx = await requireUser();
  const res = await toActionResult(() => app.friends.requestFriend(ctx, input));
  if (res.ok) revalidate();
  return res;
}

/** From the page of someone you share history with (their email isn't shown there). */
export async function sendFriendRequestTo(userId: string): Promise<ActionResult<{ status: "sent" | "accepted" }>> {
  const ctx = await requireUser();
  const res = await toActionResult(() => app.friends.requestFriendById(ctx, userId));
  if (res.ok) revalidate();
  return res;
}

export async function respondToFriendRequest(friendshipId: string, accept: boolean): Promise<ActionResult> {
  const ctx = await requireUser();
  const res = await toActionResult(() => app.friends.respondToRequest(ctx, friendshipId, accept));
  if (res.ok) revalidate();
  return res;
}

export async function removeFriend(friendshipId: string): Promise<ActionResult> {
  const ctx = await requireUser();
  const res = await toActionResult(() => app.friends.removeFriend(ctx, friendshipId));
  if (res.ok) revalidate();
  return res;
}

// --- Groups ----------------------------------------------------------------------

export async function createGroup(input: GroupInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireUser();
  const res = await toActionResult(async () => ({ id: (await app.friends.createGroup(ctx, input)).id }));
  if (res.ok) revalidate();
  return res;
}

export async function updateGroup(id: string, input: GroupInput): Promise<ActionResult> {
  const ctx = await requireUser();
  const res = await toActionResult(async () => {
    await app.friends.updateGroup(ctx, id, input);
  });
  if (res.ok) revalidate();
  return res;
}

export async function deleteGroup(id: string): Promise<ActionResult> {
  const ctx = await requireUser();
  const res = await toActionResult(() => app.friends.deleteGroup(ctx, id));
  if (res.ok) revalidate();
  return res;
}

// --- Shared expenses -------------------------------------------------------------

export async function createSharedExpense(input: SharedExpenseInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireUser();
  const res = await toActionResult(async () => ({ id: (await app.friends.createExpense(ctx, input)).id }));
  if (res.ok) revalidate();
  return res;
}

export async function updateSharedExpense(id: string, input: SharedExpenseInput): Promise<ActionResult> {
  const ctx = await requireUser();
  const res = await toActionResult(async () => {
    await app.friends.updateExpense(ctx, id, input);
  });
  if (res.ok) revalidate();
  return res;
}

export async function deleteSharedExpense(id: string): Promise<ActionResult> {
  const ctx = await requireUser();
  const res = await toActionResult(() => app.friends.deleteExpense(ctx, id));
  if (res.ok) revalidate();
  return res;
}

// --- Settling up -----------------------------------------------------------------

export async function recordSettlement(input: SettlementInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireUser();
  const res = await toActionResult(async () => ({ id: (await app.friends.settle(ctx, input)).id }));
  if (res.ok) revalidate();
  return res;
}

export async function deleteSettlement(id: string): Promise<ActionResult> {
  const ctx = await requireUser();
  const res = await toActionResult(() => app.friends.deleteSettlement(ctx, id));
  if (res.ok) revalidate();
  return res;
}
