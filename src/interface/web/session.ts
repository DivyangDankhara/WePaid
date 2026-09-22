import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { MemberContext, UserContext } from "@/application/context";
import type { PersonalContext } from "@/application/use-cases/personal";
import { app } from "@/interface/app";
import { resolveMember, resolveUser } from "@/interface/context";

/**
 * Web-only helpers for React Server Components and server actions: resolve the
 * caller from the request's cookies and *redirect* when something is missing.
 * The HTTP API (src/interface/http) uses the same resolvers but returns 401/403.
 */

const getUser = cache(async (): Promise<UserContext | null> => resolveUser(await headers()));
const getMember = cache(async (): Promise<MemberContext | null> => resolveMember(await headers()));

/** Signed-in user, membership or not (onboarding, landing). */
export const getMembership = cache(async () => {
  const user = await getUser();
  if (!user) return null;
  const m = await app.household.membershipOf(user);
  return { user, member: m?.member ?? null, household: m?.household ?? null } as const;
});

/** The authorization boundary for every (app) page and web action. */
export async function requireMember(): Promise<MemberContext> {
  if (!(await getUser())) redirect("/login");
  const ctx = await getMember();
  if (!ctx) redirect("/onboarding");
  return ctx;
}

/** Signed-in user without needing a household (onboarding). */
export async function requireUser(): Promise<UserContext> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

/** Membership + the personal ledger (created on first use, in the household's currency). */
export async function requirePersonal(): Promise<MemberContext & PersonalContext> {
  const ctx = await requireMember();
  const { profile } = await app.personal.withProfile(ctx);
  return { ...ctx, profile };
}
