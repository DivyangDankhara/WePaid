"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * The shell reads the friend-request count once and keeps its layout across client navigation, so
 * its badge can lag behind. The Friends page knows the real count: when the two differ, refresh, which
 * re-renders the shell with the new count.
 */
export function SyncRequestBadge({ count }: { count: number }) {
  const router = useRouter();
  useEffect(() => {
    const shown = document.querySelector<HTMLElement>("[data-friend-requests]")?.dataset.friendRequests;
    if (shown !== undefined && Number(shown) !== count) router.refresh();
  }, [count, router]);
  return null;
}
