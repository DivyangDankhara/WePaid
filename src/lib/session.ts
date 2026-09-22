import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";

/** Session lookup is deduped per request so layouts, pages and actions can all call it. */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

export const getMembership = cache(async () => {
  const session = await getSession();
  if (!session) return null;
  const row = await db.query.members.findFirst({
    where: and(eq(schema.members.userId, session.user.id), isNull(schema.members.leftAt)),
    with: { household: true },
  });
  if (!row) return { session, member: null, household: null } as const;
  return { session, member: row, household: row.household } as const;
});

/**
 * The authorization boundary. Every page and server action inside the app
 * calls this first; every query is then scoped by the returned householdId.
 */
export async function requireMember() {
  const m = await getMembership();
  if (!m) redirect("/login");
  if (!m.member || !m.household) redirect("/onboarding");
  return {
    session: m.session,
    member: m.member,
    household: m.household,
    householdId: m.household.id,
  };
}

/** For pages outside the app shell (login, onboarding) that need to bounce signed-in users. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export class UnauthorizedError extends Error {
  constructor(message = "Not allowed") {
    super(message);
    this.name = "UnauthorizedError";
  }
}
