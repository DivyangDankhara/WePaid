"use client";

import { ACTION_FAILED, runAction } from "@/ui/web/lib/run-action";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2Icon } from "lucide-react";
import { deleteSharedExpense } from "@/interface/web/actions/friends";
import { ConfirmButton } from "@/ui/web/components/friends/confirm-button";

/** `then`: where to go once it is gone (its group, or the one other person on it). */
export function DeleteSharedExpenseButton({ id, then = "/friends" }: { id: string; then?: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      trigger={{ variant: "destructive", size: "sm" }}
      title="Delete this expense?"
      description="It disappears for everyone on it, and the balances it created go with it. This cannot be undone."
      confirmLabel="Delete"
      cancelLabel="Keep it"
      destructive
      onConfirm={async () => {
        const res = await runAction(() => deleteSharedExpense(id), ACTION_FAILED);
        if (!res.ok) {
          toast.error(res.error, { id: res.error });
          return false;
        }
        toast.success("Expense deleted");
        router.replace(then);
        router.refresh();
        return true;
      }}
    >
      <Trash2Icon data-icon="inline-start" /> Delete
    </ConfirmButton>
  );
}
