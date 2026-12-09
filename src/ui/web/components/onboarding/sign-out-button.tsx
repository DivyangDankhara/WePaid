"use client";

import { useRouter } from "next/navigation";
import { signOut } from "@/ui/web/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="underline-offset-4 hover:underline touch:inline-flex touch:min-h-11 touch:items-center touch:px-1"
      onClick={async () => {
        await signOut();
        router.push("/login");
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}
