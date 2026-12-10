import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/ui/web/components/ui/button";
import { Logo } from "@/ui/web/components/app/logo";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo className="text-lg" />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">That link does not go anywhere in this household.</p>
      </div>
      <Button render={<Link href="/home" />}>Back home</Button>
    </div>
  );
}
