"use client";

import { useEffect } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="py-10">
      <EmptyState
        icon={<TriangleAlertIcon />}
        title="Something went wrong"
        description={error.digest ? `Reference ${error.digest}` : error.message}
        action={<Button onClick={reset}>Try again</Button>}
      />
    </div>
  );
}
