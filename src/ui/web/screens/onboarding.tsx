import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/ui/web/components/app/logo";
import { OnboardingForms } from "@/ui/web/components/onboarding/onboarding-forms";
import { SignOutButton } from "@/ui/web/components/onboarding/sign-out-button";
import { getMembership } from "@/interface/web/session";

export const metadata: Metadata = { title: "Set up your household" };

export default async function OnboardingPage() {
  const m = await getMembership();
  if (!m) redirect("/login");
  if (m.member) redirect("/home");

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Logo className="mb-8 text-lg" />
      <div className="w-full max-w-md">
        <h1 className="text-center text-2xl font-semibold tracking-tight">Hi {m.user.user.name.split(" ")[0]} 👋</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          Start a household for the people you share things with, or join one that already exists.
        </p>
        <div className="mt-8">
          <OnboardingForms />
        </div>
      </div>
      <div className="mt-10 text-center text-xs text-muted-foreground">
        Signed in as {m.user.user.email} · <SignOutButton />
      </div>
    </div>
  );
}
