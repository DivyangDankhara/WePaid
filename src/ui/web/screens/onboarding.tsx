import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/ui/web/components/app/logo";
import { withNext } from "@/ui/web/components/auth/next-path";
import { OnboardingForms } from "@/ui/web/components/onboarding/onboarding-forms";
import { SignOutButton } from "@/ui/web/components/onboarding/sign-out-button";
import Link from "next/link";
import { getMembership } from "@/interface/web/session";

export const metadata: Metadata = { title: "Set up your household" };

type Search = { join?: string | string[]; code?: string | string[] };

/** `?join=1` or `?code=ABCD2345` (from sign-up, or an invite link) opens on the Join tab. */
export default async function OnboardingPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const code = typeof sp.code === "string" && sp.code.trim() ? sp.code.trim().slice(0, 32) : null;
  const join = sp.join !== undefined || code !== null;

  const m = await getMembership();
  if (!m) redirect(withNext("/login", join ? `/onboarding?join=1${code ? `&code=${encodeURIComponent(code)}` : ""}` : null));
  if (m.member) redirect("/home");

  const firstName = m.user.user.name.trim().split(/\s+/)[0] || "there";
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Logo className="mb-8 text-lg" />
      <div className="w-full max-w-md">
        <h1 className="text-center text-2xl font-semibold tracking-tight">Hi {firstName} 👋</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          {join
            ? "Enter the invite code you were sent to join their household."
            : "Start a household for the people you share things with, or join one that already exists."}
        </p>
        <div className="mt-8">
          <OnboardingForms join={join} code={code} />
        </div>
        {/* Personal and friends belong to you, not a household: reachable before joining one and after leaving. */}
        <div className="mt-6 text-center text-sm text-muted-foreground">
          <p>Not now? These work without a household:</p>
          <div className="mt-1 flex justify-center gap-6">
            <Link href="/me" className="inline-flex items-center font-medium text-foreground underline-offset-4 hover:underline touch:min-h-11">
              Your own money
            </Link>
            <Link href="/friends" className="inline-flex items-center font-medium text-foreground underline-offset-4 hover:underline touch:min-h-11">
              Friends
            </Link>
          </div>
        </div>
      </div>
      <div className="mt-10 text-center text-xs text-muted-foreground">
        Signed in as {m.user.user.email} · <SignOutButton />
      </div>
    </div>
  );
}
