"use client";

import { useRouter } from "next/navigation";
import { cn } from "cn";
import { signOut } from "@/ui/web/lib/auth-client";
import { Button } from "@/ui/web/components/ui/button";

/**
 * Signs out of this device. `inline` is a link-like control inside a sentence (onboarding's
 * "Signed in as … · Sign out"); otherwise an outline button, so it doesn't read as plain text.
 */
export function SignOutButton({ inline = false, className }: { inline?: boolean; className?: string }) {
  const router = useRouter();
  const onClick = async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };
  if (!inline) {
    return (
      <Button type="button" variant="outline" size="sm" className={className} onClick={onClick}>
        Sign out of this device
      </Button>
    );
  }
  return (
    <button
      type="button"
      className={cn("font-medium text-foreground underline underline-offset-4 touch:inline-flex touch:min-h-11 touch:items-center touch:px-1", className)}
      onClick={onClick}
    >
      Sign out
    </button>
  );
}
