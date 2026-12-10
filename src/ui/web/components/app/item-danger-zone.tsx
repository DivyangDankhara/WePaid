"use client";

import { ACTION_FAILED, runAction } from "@/ui/web/lib/run-action";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArchiveIcon, ArchiveRestoreIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteItem, setItemArchived } from "@/interface/web/actions/items";
import { isActionRedirect } from "@/ui/web/components/app/action-redirect";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/ui/web/components/ui/alert-dialog";
import { Button } from "@/ui/web/components/ui/button";

export function ItemDangerZone({
  itemId,
  name,
  isArchived,
  expenseCount,
}: {
  itemId: string;
  name: string;
  isArchived: boolean;
  expenseCount: number;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    // Deliberately flat (a plain border, no card fill): the danger zone sits apart from the item's cards.
    <section className="rounded-xl border p-4">
      <h2 className="text-base font-medium">Archive or delete</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {isArchived
          ? "This item is archived: hidden from the add-expense screen, history kept."
          : "Archiving hides the item from the add-expense screen but keeps every expense and total."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await runAction(() => setItemArchived(itemId, !isArchived), ACTION_FAILED);
              if (!res.ok) return void toast.error(res.error, { id: res.error });
              toast.success(isArchived ? `${name} restored` : `${name} archived`);
              // From the edit page, back to the item, where the archived banner says what changed.
              router.push(`/items/${itemId}`);
            })
          }
        >
          {isArchived ? <ArchiveRestoreIcon data-icon="inline-start" /> : <ArchiveIcon data-icon="inline-start" />}
          {isArchived ? "Unarchive" : "Archive"}
        </Button>

        {expenseCount === 0 ? (
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="destructive" disabled={pending} />}>
              <Trash2Icon data-icon="inline-start" /> Delete
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
                <AlertDialogDescription>It has no expenses, so nothing else is affected.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  disabled={pending}
                  variant="destructive"
                  onClick={() =>
                    start(async () => {
                      try {
                        const res = await runAction(() => deleteItem(itemId), ACTION_FAILED);
                        if (res && !res.ok) toast.error(res.error, { id: res.error });
                      } catch (error) {
                        // Deleting redirects to /items, which is how success arrives.
                        if (!isActionRedirect(error)) throw error;
                        toast.success(`${name} deleted`);
                      }
                    })
                  }
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          <span className="self-center text-xs text-muted-foreground">
            Delete is unavailable — {expenseCount} expense{expenseCount === 1 ? "" : "s"} reference this item.
          </span>
        )}
      </div>
    </section>
  );
}

/** Archive or unarchive from the item's own page, where people look for it (not only under Edit). */
export function ItemArchiveButton({ itemId, name, isArchived }: { itemId: string; name: string; isArchived: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await runAction(() => setItemArchived(itemId, !isArchived), ACTION_FAILED);
          if (!res.ok) toast.error(res.error, { id: res.error });
          else toast.success(isArchived ? `${name} restored` : `${name} archived`);
        })
      }
    >
      {isArchived ? <ArchiveRestoreIcon data-icon="inline-start" /> : <ArchiveIcon data-icon="inline-start" />}
      {isArchived ? "Unarchive" : "Archive"}
    </Button>
  );
}
