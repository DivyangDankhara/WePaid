"use client";

import { useEffect } from "react";
import { TriangleAlertIcon, WifiOffIcon } from "lucide-react";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { Button } from "@/ui/web/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // A request that never reached the server is not "something went wrong": say what to do.
  const network = /failed to fetch|load failed|networkerror|network request failed/i.test(error.message) || (typeof navigator !== "undefined" && !navigator.onLine);
  return (
    <div className="py-10">
      <EmptyState
        icon={network ? <WifiOffIcon /> : <TriangleAlertIcon />}
        title={network ? "Couldn't reach WePaid" : "Something went wrong"}
        description={network ? "Check your connection, then try again." : error.digest ? `Reference ${error.digest}` : error.message}
        action={<Button onClick={reset}>Try again</Button>}
      />
    </div>
  );
}
