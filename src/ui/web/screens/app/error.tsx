"use client";

import { useEffect } from "react";
import { TriangleAlertIcon, WifiOffIcon } from "lucide-react";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { Button } from "@/ui/web/components/ui/button";

/**
 * The error boundary for every page (the app's and, via src/app/error.tsx, the landing, sign-in and
 * onboarding pages). `retry` fetches the page from the server again; `reset` only re-rendered what
 * had already failed, so "Try again" could never recover from a server error.
 */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // A request that never reached the server is not "something went wrong": say what to do.
  const network = /failed to fetch|load failed|networkerror|network request failed/i.test(error.message) || (typeof navigator !== "undefined" && !navigator.onLine);
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10">
      <EmptyState
        icon={network ? <WifiOffIcon /> : <TriangleAlertIcon />}
        title={network ? "Couldn't reach WePaid" : "Something went wrong"}
        description={network ? "Check your connection, then try again." : error.digest ? `Reference ${error.digest}` : error.message}
        action={<Button onClick={() => retry()}>Try again</Button>}
      />
    </div>
  );
}
