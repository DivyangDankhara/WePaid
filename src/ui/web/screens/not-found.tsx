import type { Metadata } from "next";
import Link from "next/link";
import { getMembership } from "@/interface/web/session";
import { Button } from "@/ui/web/components/ui/button";
import { Logo } from "@/ui/web/components/app/logo";

export const metadata: Metadata = { title: "Page not found" };

/** For everyone who can land on a dead link: members, people without a household, and visitors. */
export default async function NotFound() {
  const m = await getMembership().catch(() => null);
  const home = m?.member ? { href: "/home", label: "Back home" } : m ? { href: "/account", label: "Back to your page" } : { href: "/", label: "Go to WePaid" };
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo className="text-lg" />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">That page doesn&apos;t exist, or it was deleted.</p>
      </div>
      <Button render={<Link href={home.href} />}>{home.label}</Button>
    </div>
  );
}
