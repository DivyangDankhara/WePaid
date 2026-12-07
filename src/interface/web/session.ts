import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import type { PersonalContext } from "@wepaid/core/application/use-cases/personal";
import { app } from "@/interface/app";
import { memberOf, resolveUser } from "@/interface/context";

/**
 * Web-only helpers for React Server Components and server actions: resolve the
 * caller from the request's cookies and *redirect* when something is missing.
 * The HTTP API (src/interface/http) uses the same resolvers but returns 401/403.
 * Both are cached per request, so a layout and its page share one session lookup.
 */

const getUser = cache(async (): Promise<UserContext | null> => resolveUser(await headers()));
const getMember = cache(async (): Promise<MemberContext | null> => {
  const user = await getUser();
  return user ? memberOf(user) : null;
});

/** The caller's active membership, or null (no redirect): pages that work with or without a household. */
export const currentMember = getMember;

/** Signed-in user, membership or not (onboarding, landing). */
export const getMembership = cache(async () => {
  const user = await getUser();
  if (!user) return null;
  const m = await getMember();
  return { user, member: m?.member ?? null, household: m?.household ?? null } as const;
});

/**
 * Request header carrying the path of the page being rendered (`/items/abc?x=1`).
 * Server components can't see their own URL, so a `src/proxy.ts` sets it; the
 * sign-in page then returns the visitor there. Whatever a client sends in it is
 * only ever used as a `?next=` that /login validates as a same-site path.
 */
export const REQUEST_PATH_HEADER = "x-wepaid-path";

/** "/login", plus `?next=` when we know the page the visitor was trying to open. */
async function loginUrl(): Promise<string> {
  const h = await headers();
  let path = h.get(REQUEST_PATH_HEADER);
  // A server action posts to the page it lives on, and the browser names that page in Referer.
  if (!path && h.has("next-action")) {
    try {
      const referer = new URL(h.get("referer") ?? "");
      if (referer.host === h.get("host")) path = referer.pathname + referer.search;
    } catch {}
  }
  if (!path || !path.startsWith("/") || path.startsWith("//") || path === "/" || path === "/home") return "/login";
  return `/login?next=${encodeURIComponent(path)}`;
}

/** The authorization boundary for every (app) page and web action. */
export async function requireMember(): Promise<MemberContext> {
  if (!(await getUser())) redirect(await loginUrl());
  const ctx = await getMember();
  if (!ctx) redirect("/onboarding");
  return ctx;
}

/** Signed-in user without needing a household (onboarding). */
export async function requireUser(): Promise<UserContext> {
  const user = await getUser();
  if (!user) redirect(await loginUrl());
  return user;
}

/**
 * The personal ledger (created on first use), for pages and actions that belong to the user rather
 * than a household: they keep working after leaving one. `household`/`member` are the active
 * membership when there is one, for pages that also show something about it.
 */
export async function requirePersonal(): Promise<PersonalContext & { household: MemberContext["household"] | null; member: MemberContext["member"] | null }> {
  const user = await requireUser();
  const [personal, membership] = await Promise.all([app.personal.withProfile(user), getMember()]);
  return { ...personal, household: membership?.household ?? null, member: membership?.member ?? null };
}

/** Membership + the personal ledger: household pages that also show your own money (Home). */
export async function requireMemberWithPersonal(): Promise<MemberContext & PersonalContext> {
  const ctx = await requireMember();
  const { profile } = await app.personal.withProfile(ctx);
  return { ...ctx, profile };
}
