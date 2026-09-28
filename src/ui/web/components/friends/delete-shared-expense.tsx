"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2Icon } from "lucide-react";
import { deleteSharedExpense } from "@/interface/web/actions/friends";
import { ConfirmButton } from "@/ui/web/components/friends/confirm-button";

export function DeleteSharedExpenseButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      trigger={{ variant: "outline", size: "sm" }}
      title="Delete this expense?"
      description="It disappears for everyone on it, and the balances it created go with it. This cannot be undone."
      confirmLabel="Delete"
      cancelLabel="Keep it"
      destructive
      onConfirm={async () => {
        const res = await deleteSharedExpense(id);
        if (!res.ok) {
          toast.error(res.error);
          return false;
        }
        toast.success("Expense deleted");
        router.push("/friends");
        router.refresh();
        return true;
      }}
    >
      <Trash2Icon data-icon="inline-start" /> Delete
    </ConfirmButton>
  );
}
