"use client";

import { ACTION_FAILED, runAction } from "@/ui/web/lib/run-action";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Undo2Icon } from "lucide-react";
import { deleteSettlement } from "@/interface/web/actions/friends";
import { ConfirmButton } from "@/ui/web/components/friends/confirm-button";

/** Undo a recorded payment — the balance it paid down comes back. Either party can do it. */
export function DeleteSettlementButton({ id, summary }: { id: string; summary: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      trigger={{ variant: "ghost", size: "icon-sm", "aria-label": `Undo settlement: ${summary}`, className: "shrink-0 text-destructive hover:text-destructive" }}
      title="Undo this settlement?"
      description={`${summary}. Removing it puts that amount back on the balance, for both of you.`}
      confirmLabel="Undo settlement"
      cancelLabel="Keep it"
      destructive
      onConfirm={async () => {
        const res = await runAction(() => deleteSettlement(id), ACTION_FAILED);
        if (!res.ok) {
          toast.error(res.error, { id: res.error });
          return false;
        }
        toast.success("Settlement removed");
        router.refresh();
        return true;
      }}
    >
      <Undo2Icon />
    </ConfirmButton>
  );
}
