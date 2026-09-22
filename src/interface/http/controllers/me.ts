import { app } from "@/interface/app";
import { json, withUser } from "@/interface/http/handlers";

/** GET /me — account, household membership (if any), personal profile. The first call a client makes. */
export const whoAmI = withUser(async (user, req) => {
  const [membership, personal] = await Promise.all([app.household.membershipOf(user), app.personal.withProfile(user)]);
  return json(req, {
    user: user.user,
    membership: membership ? { member: membership.member, household: membership.household } : null,
    personal: personal.profile,
  });
});
