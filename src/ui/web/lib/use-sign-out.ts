"use client";

import { useRouter } from "next/navigation";
import { signOut } from "@/ui/web/lib/auth-client";

/** Sign out, then land on the sign-in page with nothing of the old session left on screen. */
export function useSignOut() {
  const router = useRouter();
  return async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };
}
