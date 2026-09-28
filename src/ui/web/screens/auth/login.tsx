import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/ui/web/components/auth/auth-forms";
import { safeNextPath } from "@/ui/web/components/auth/next-path";
import { getMembership } from "@/interface/web/session";

export const metadata: Metadata = { title: "Sign in" };

/** `?next=/items/abc` — where a signed-out visitor was headed; they go back there after signing in. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNextPath((await searchParams).next);
  if (await getMembership()) redirect(next ?? "/home");
  return <LoginForm next={next} />;
}
