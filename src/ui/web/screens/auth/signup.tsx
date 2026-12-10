import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignupForm } from "@/ui/web/components/auth/auth-forms";
import { safeNextPath } from "@/ui/web/components/auth/next-path";
import { getMembership } from "@/interface/web/session";

export const metadata: Metadata = { title: "Create account" };

type Search = { next?: string | string[]; join?: string | string[]; code?: string | string[] };

/**
 * `?join=1` (the landing page's "I have an invite code") or `?code=ABCD2345`
 * (an invite link) says the visitor is joining a household: the copy says so
 * and onboarding opens on its Join tab, with the code filled in.
 */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const next = safeNextPath(sp.next);
  const code = typeof sp.code === "string" && sp.code.trim() ? sp.code.trim().slice(0, 32) : null;
  // Already signed in: an invite link still means "join", so take the code to onboarding instead of
  // dropping it on the way to Home (which sent a household-less user to an empty Join field).
  if (await getMembership()) {
    if (code !== null || sp.join !== undefined) redirect(`/onboarding?join=1${code ? `&code=${encodeURIComponent(code)}` : ""}`);
    redirect(next ?? "/home");
  }
  return <SignupForm next={next} join={sp.join !== undefined || code !== null} code={code} />;
}
