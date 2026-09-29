import { conflict } from "@wepaid/core/application/errors";
import { app } from "@/interface/app";
import { json, noContent, query, readJson, withMember, withUser } from "@/interface/http/handlers";

/** GET /household — the caller's household with active members and their own member row. */
export const getHousehold = withMember(async (ctx, req) => json(req, { household: ctx.household, me: ctx.member, members: await app.household.listMembers(ctx) }));

/** POST /household — create (caller must not already be in one). */
export const createHousehold = withUser(async (user, req) => {
  if (await app.household.membershipOf(user)) throw conflict("You are already in a household");
  return json(req, await app.household.create(user, await readJson(req)), { status: 201 });
});

/** PATCH /household — owner: rename / change currency. */
export const updateHousehold = withMember(async (ctx, req) => json(req, await app.household.update(ctx, await readJson(req))));

/** GET /household/allowed-currencies — codes PATCH /household accepts now (same decimals once amounts exist). */
export const allowedCurrencies = withMember(async (ctx, req) => json(req, await app.household.allowedCurrencies(ctx)));

/** POST /household/join — { code } */
export const joinHousehold = withUser(async (user, req) => json(req, await app.household.join(user, await readJson(req)), { status: 201 }));

/** POST /household/invite-code — owner: rotate. */
export const regenerateInviteCode = withMember(async (ctx, req) => json(req, { code: await app.household.regenerateInviteCode(ctx) }));

/**
 * POST /household/leave → 204. The last member to leave gets 200 { inviteCode }
 * instead: the code rotates then, and the new one is the only way back in.
 */
export const leaveHousehold = withMember(async (ctx, req) => {
  const { inviteCode } = await app.household.leave(ctx);
  return inviteCode ? json(req, { inviteCode }) : noContent(req);
});

/** GET /household/members?includeFormer=1 — never exposes other members' emails. */
export const listMembers = withMember(async (ctx, req) => {
  const rows = query(req).includeFormer === "1" ? await app.household.listMembersIncludingFormer(ctx) : await app.household.listMembers(ctx);
  return json(
    req,
    rows.map((m) => ({ id: m.id, displayName: m.displayName, color: m.color, role: m.role, joinedAt: m.joinedAt, leftAt: m.leftAt, isMe: m.id === ctx.member.id })),
  );
});

/** GET/PATCH /household/members/me */
export const getMe = withMember(async (ctx, req) => json(req, ctx.member));
export const updateMyProfile = withMember(async (ctx, req) => json(req, await app.household.updateProfile(ctx, await readJson(req))));

/** DELETE /household/members/:id — owner: soft-remove. Rotates the invite code (read it again from GET /household). */
export const removeMember = withMember(async (ctx, req, { id }) => {
  await app.household.removeMember(ctx, id);
  return noContent(req);
});

/** PATCH /household/members/:id/member-since — owner: { memberSince: "YYYY-MM-DD" } (start of their first period). */
export const setMemberSince = withMember(async (ctx, req, { id }) => {
  await app.household.setMemberSince(ctx, id, await readJson(req));
  return noContent(req);
});

/** POST /household/members/:id/transfer-ownership */
export const transferOwnership = withMember(async (ctx, req, { id }) => {
  await app.household.transferOwnership(ctx, id);
  return noContent(req);
});
