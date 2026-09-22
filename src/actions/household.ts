"use server";

import { and, eq, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { MEMBER_COLORS } from "@/lib/constants";
import { generateInviteCode } from "@/lib/ids";
import { getMembership, requireMember, requireUser } from "@/lib/session";
import {
  fail,
  householdInput,
  inviteCodeInput,
  profileInput,
  zodFail,
  type ActionResult,
  type HouseholdInput,
  type ProfileInput,
} from "@/lib/validation";

async function pickColor(householdId: string) {
  const used = new Set(
    (
      await db
        .select({ color: schema.members.color })
        .from(schema.members)
        .where(eq(schema.members.householdId, householdId))
    ).map((r) => r.color),
  );
  return MEMBER_COLORS.find((c) => !used.has(c)) ?? MEMBER_COLORS[used.size % MEMBER_COLORS.length];
}

async function uniqueInviteCode() {
  for (let i = 0; i < 5; i++) {
    const code = generateInviteCode();
    const clash = await db.query.households.findFirst({ where: eq(schema.households.inviteCode, code) });
    if (!clash) return code;
  }
  throw new Error("Could not generate a unique invite code");
}

export async function createHousehold(input: HouseholdInput): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser();
  const existing = await getMembership();
  if (existing?.member) return fail("You are already in a household");

  const parsed = householdInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  const inviteCode = await uniqueInviteCode();
  const [household] = await db
    .insert(schema.households)
    .values({ name: parsed.data.name, currency: parsed.data.currency, inviteCode })
    .returning({ id: schema.households.id });

  await db.insert(schema.members).values({
    householdId: household.id,
    userId: session.user.id,
    role: "owner",
    displayName: session.user.name,
    color: MEMBER_COLORS[0],
  });

  revalidatePath("/", "layout");
  redirect("/home");
}

export async function joinHousehold(input: { code: string }): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser();
  const existing = await getMembership();
  if (existing?.member) return fail("You are already in a household");

  const parsed = inviteCodeInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  const household = await db.query.households.findFirst({
    where: eq(schema.households.inviteCode, parsed.data.code),
  });
  if (!household) return fail("No household has that invite code", { code: ["No household has that invite code"] });

  // Re-joining after being removed: reactivate the old row so history stays attached.
  const previous = await db.query.members.findFirst({
    where: and(eq(schema.members.householdId, household.id), eq(schema.members.userId, session.user.id)),
  });
  if (previous) {
    await db
      .update(schema.members)
      .set({ leftAt: null, joinedAt: new Date() })
      .where(eq(schema.members.id, previous.id));
  } else {
    await db.insert(schema.members).values({
      householdId: household.id,
      userId: session.user.id,
      role: "member",
      displayName: session.user.name,
      color: await pickColor(household.id),
    });
  }

  revalidatePath("/", "layout");
  redirect("/home");
}

export async function updateHousehold(input: HouseholdInput): Promise<ActionResult> {
  const { householdId, member } = await requireMember();
  if (member.role !== "owner") return fail("Only the owner can change household settings");
  const parsed = householdInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  await db.update(schema.households).set(parsed.data).where(eq(schema.households.id, householdId));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function regenerateInviteCode(): Promise<ActionResult<{ code: string }>> {
  const { householdId, member } = await requireMember();
  if (member.role !== "owner") return fail("Only the owner can regenerate the invite code");
  const code = await uniqueInviteCode();
  await db.update(schema.households).set({ inviteCode: code }).where(eq(schema.households.id, householdId));
  revalidatePath("/settings");
  return { ok: true, data: { code } };
}

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  const { member } = await requireMember();
  const parsed = profileInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  await db.update(schema.members).set(parsed.data).where(eq(schema.members.id, member.id));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function removeMember(memberId: string): Promise<ActionResult> {
  const { householdId, member } = await requireMember();
  if (member.role !== "owner") return fail("Only the owner can remove members");
  if (memberId === member.id) return fail("You cannot remove yourself — transfer ownership first");

  const target = await db.query.members.findFirst({
    where: and(
      eq(schema.members.id, memberId),
      eq(schema.members.householdId, householdId),
      isNull(schema.members.leftAt),
    ),
  });
  if (!target) return fail("Member not found");

  // Soft-remove: their expenses stay attributed to them.
  await db.update(schema.members).set({ leftAt: new Date() }).where(eq(schema.members.id, memberId));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function transferOwnership(memberId: string): Promise<ActionResult> {
  const { householdId, member } = await requireMember();
  if (member.role !== "owner") return fail("Only the owner can transfer ownership");
  const target = await db.query.members.findFirst({
    where: and(
      eq(schema.members.id, memberId),
      eq(schema.members.householdId, householdId),
      isNull(schema.members.leftAt),
      ne(schema.members.id, member.id),
    ),
  });
  if (!target) return fail("Member not found");
  await db.transaction(async (tx) => {
    await tx.update(schema.members).set({ role: "member" }).where(eq(schema.members.id, member.id));
    await tx.update(schema.members).set({ role: "owner" }).where(eq(schema.members.id, memberId));
  });
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/**
 * Leave the household you are in. Soft: your row gets `leftAt`, your expenses
 * stay attributed to you, and rejoining with the invite code reactivates you.
 * An owner can only leave once nobody else is left — otherwise transfer first.
 */
export async function leaveHousehold(): Promise<ActionResult> {
  const { householdId, member } = await requireMember();
  if (member.role === "owner") {
    const others = await db.query.members.findMany({
      where: and(
        eq(schema.members.householdId, householdId),
        isNull(schema.members.leftAt),
        ne(schema.members.id, member.id),
      ),
      columns: { id: true },
    });
    if (others.length > 0) return fail("Transfer ownership to another member before leaving");
  }
  await db.update(schema.members).set({ leftAt: new Date() }).where(eq(schema.members.id, member.id));
  revalidatePath("/", "layout");
  redirect("/onboarding");
}
