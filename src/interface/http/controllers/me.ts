import { app } from "@/interface/app";
import { json, noContent, readJson, withUser } from "@/interface/http/handlers";

/** GET /me — account, household membership (if any), personal profile. The first call a client makes. */
export const whoAmI = withUser(async (user, req) => {
  const [membership, personal] = await Promise.all([app.household.membershipOf(user), app.personal.withProfile(user)]);
  return json(req, {
    user: user.user,
    membership: membership ? { member: membership.member, household: membership.household } : null,
    personal: personal.profile,
  });
});

/**
 * DELETE /me { confirmEmail } — delete the account. 409 for an owner who still has members (hand
 * over ownership first). 204 on success; the bearer token stops working.
 */
export const deleteMe = withUser(async (user, req) => {
  await app.account.delete(user, await readJson(req));
  return noContent(req);
});
