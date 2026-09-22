import type { MemberContext, UserContext } from "@/application/context";
import { badRequest, conflict, forbidden, notFound, parseOrThrow } from "@/application/errors";
import type { Repositories } from "@/application/ports/repositories";
import { householdInput, inviteCodeInput, profileInput } from "@/application/validation";
import { MEMBER_COLORS } from "@/domain/constants";
import type { Household, Member } from "@/domain/entities";
import { generateInviteCode } from "@/domain/ids";

export function createHouseholdUseCases(repos: Repositories) {
  async function pickColor(householdId: string) {
    const used = new Set(await repos.members.usedColors(householdId));
    return MEMBER_COLORS.find((c) => !used.has(c)) ?? MEMBER_COLORS[used.size % MEMBER_COLORS.length];
  }

  async function uniqueInviteCode() {
    for (let i = 0; i < 5; i++) {
      const code = generateInviteCode();
      if (!(await repos.households.findByInviteCode(code))) return code;
    }
    throw new Error("Could not generate a unique invite code");
  }

  function requireOwner(ctx: MemberContext, what: string) {
    if (ctx.member.role !== "owner") throw forbidden(`Only the owner can ${what}`);
  }

  async function activeOther(ctx: MemberContext, memberId: string) {
    const target = await repos.members.findById(memberId, ctx.householdId);
    if (!target || target.leftAt || target.id === ctx.member.id) throw notFound("Member");
    return target;
  }

  /** The caller's active membership + household, or null (used by transports to build a MemberContext). */
  async function membershipOf(user: UserContext): Promise<MemberContext | null> {
    const row = await repos.members.findActiveByUser(user.userId);
    if (!row) return null;
    const { household, ...member } = row;
    return { ...user, member, household, householdId: household.id };
  }

  return {
    membershipOf,

    async create(user: UserContext, input: unknown): Promise<{ household: Household; member: Member }> {
      if (await repos.members.findActiveByUser(user.userId)) throw conflict("You are already in a household");
      const data = parseOrThrow(householdInput, input);
      const household = await repos.households.create({ name: data.name, currency: data.currency, inviteCode: await uniqueInviteCode() });
      const member = await repos.members.create({
        householdId: household.id,
        userId: user.userId,
        role: "owner",
        displayName: user.user.name,
        color: MEMBER_COLORS[0],
      });
      return { household, member };
    },

    async join(user: UserContext, input: unknown): Promise<{ household: Household; member: Member }> {
      if (await repos.members.findActiveByUser(user.userId)) throw conflict("You are already in a household");
      const { code } = parseOrThrow(inviteCodeInput, input);
      const household = await repos.households.findByInviteCode(code);
      if (!household) throw badRequest("No household has that invite code", { code: ["No household has that invite code"] });
      // Re-joining after being removed reactivates the old row so history stays attached.
      const previous = await repos.members.findByHouseholdAndUser(household.id, user.userId);
      const member = previous
        ? await repos.members.update(previous.id, { leftAt: null, joinedAt: new Date() })
        : await repos.members.create({
            householdId: household.id,
            userId: user.userId,
            role: "member",
            displayName: user.user.name,
            color: await pickColor(household.id),
          });
      return { household, member };
    },

    async update(ctx: MemberContext, input: unknown): Promise<Household> {
      requireOwner(ctx, "change household settings");
      return repos.households.update(ctx.householdId, parseOrThrow(householdInput, input));
    },

    async regenerateInviteCode(ctx: MemberContext): Promise<string> {
      requireOwner(ctx, "regenerate the invite code");
      const code = await uniqueInviteCode();
      await repos.households.update(ctx.householdId, { inviteCode: code });
      return code;
    },

    /** Active members. */
    listMembers: (ctx: MemberContext) => repos.members.listActive(ctx.householdId),
    /** Everyone who was ever in the household, with emails (owner-facing screens only). */
    listMembersIncludingFormer: (ctx: MemberContext) => repos.members.listAll(ctx.householdId),

    updateProfile: (ctx: MemberContext, input: unknown): Promise<Member> =>
      repos.members.update(ctx.member.id, parseOrThrow(profileInput, input)),

    /** Soft-remove: their expenses stay attributed to them. */
    async removeMember(ctx: MemberContext, memberId: string): Promise<void> {
      requireOwner(ctx, "remove members");
      if (memberId === ctx.member.id) throw badRequest("You cannot remove yourself — transfer ownership first");
      await activeOther(ctx, memberId);
      await repos.members.update(memberId, { leftAt: new Date() });
    },

    async transferOwnership(ctx: MemberContext, memberId: string): Promise<void> {
      requireOwner(ctx, "transfer ownership");
      await activeOther(ctx, memberId);
      await repos.members.transferOwnership(ctx.member.id, memberId);
    },

    /** Soft leave; rejoining with the code reactivates. An owner can only leave once nobody else is left. */
    async leave(ctx: MemberContext): Promise<void> {
      if (ctx.member.role === "owner") {
        const others = (await repos.members.listActive(ctx.householdId)).filter((m) => m.id !== ctx.member.id);
        if (others.length > 0) throw conflict("Transfer ownership to another member before leaving");
      }
      await repos.members.update(ctx.member.id, { leftAt: new Date() });
    },
  };
}

export type HouseholdUseCases = ReturnType<typeof createHouseholdUseCases>;
