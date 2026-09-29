import "server-only";

import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import type { PersonalContext } from "@wepaid/core/application/use-cases/personal";
import { app, sessionGateway } from "@/interface/app";

/**
 * Turn request headers (cookie or bearer) into the contexts use cases expect.
 * Resolve the user once, then derive the rest from it with `memberOf` /
 * `personalOf` — each `resolveUser` is a session lookup.
 */
export const resolveUser = (headers: Headers): Promise<UserContext | null> => sessionGateway.resolveUser(headers);

/** The user's active membership, or null when they are not in a household. */
export const memberOf = (user: UserContext): Promise<MemberContext | null> => app.household.membershipOf(user);

/** The user plus their personal ledger (created on first use). */
export const personalOf = (user: UserContext): Promise<PersonalContext> => app.personal.withProfile(user);

export async function resolveMember(headers: Headers): Promise<MemberContext | null> {
  const user = await resolveUser(headers);
  return user ? memberOf(user) : null;
}

export async function resolvePersonal(headers: Headers): Promise<PersonalContext | null> {
  const user = await resolveUser(headers);
  return user ? personalOf(user) : null;
}
