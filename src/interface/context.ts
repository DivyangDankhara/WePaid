import "server-only";

import type { MemberContext, UserContext } from "@/application/context";
import type { PersonalContext } from "@/application/use-cases/personal";
import { app, sessionGateway } from "@/interface/app";

/** Turn request headers (cookie or bearer) into the contexts use cases expect. */
export const resolveUser = (headers: Headers): Promise<UserContext | null> => sessionGateway.resolveUser(headers);

export async function resolveMember(headers: Headers): Promise<MemberContext | null> {
  const user = await resolveUser(headers);
  return user ? app.household.membershipOf(user) : null;
}

export async function resolvePersonal(headers: Headers): Promise<PersonalContext | null> {
  const user = await resolveUser(headers);
  return user ? app.personal.withProfile(user) : null;
}
