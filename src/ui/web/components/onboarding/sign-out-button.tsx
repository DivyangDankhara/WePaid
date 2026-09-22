"use client";

import { useRouter } from "next/navigation";
import { signOut } from "@/ui/web/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="underline-offset-4 hover:underline"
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
