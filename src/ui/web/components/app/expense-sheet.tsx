"use client";

import { ACTION_FAILED, runAction } from "@/ui/web/lib/run-action";
import { useRef, useState, useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteExpense } from "@/interface/web/actions/expenses";
import { DiscardChangesDialog } from "@/ui/web/components/app/discard-changes";
import { ExpenseForm, type ExistingExpense, type FormItem, type FormMember } from "@/ui/web/components/app/expense-form";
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/ui/web/components/ui/sheet";
import { formatDateFull } from "@wepaid/core/domain/dates";
import { focusPageHeading } from "@/ui/web/lib/focus-page";

type Props = {
  expense: (ExistingExpense & { item: { name: string; emoji?: string } }) | null;
  onOpenChange: (open: boolean) => void;
  items: FormItem[];
  members: FormMember[];
  labelSuggestions: Record<string, string[]>;
  currency: string;
  /** The household's zone, for the form's "today". */
  timeZone?: string;
  currentMemberId: string;
};

export function ExpenseSheet({ expense, onOpenChange, items, members, labelSuggestions, currency, timeZone, currentMemberId }: Props) {
  const [deleting, startDelete] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Open on the title, not the amount: tapping a row to look at it shouldn't pop the keyboard.
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Unsaved edits: closing the sheet asks before throwing them away.
  const dirty = useRef(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const requestOpenChange = (open: boolean) => {
    if (!open && dirty.current) return setAskDiscard(true);
    onOpenChange(open);
  };
  const close = () => {
    dirty.current = false;
    onOpenChange(false);
  };

  // Editing an expense on an archived item must still show that item as an option.
  const formItems = expense && !items.some((i) => i.id === expense.itemId)
    ? [...items, { id: expense.itemId, name: expense.item.name, emoji: expense.item.emoji ?? "📦", isArchived: true }]
    : items;

  return (
    <>
    <Sheet open={!!expense} onOpenChange={requestOpenChange}>
      <SheetContent side="right" className="w-full scroll-pb-24 overflow-y-auto sm:max-w-md" initialFocus={titleRef}>
        {expense ? (
          <>
            <SheetHeader className="pr-12">
              <SheetTitle ref={titleRef} tabIndex={-1}>
                Edit expense
              </SheetTitle>
              <SheetDescription>
                {expense.item.name} · {formatDateFull(expense.date)}
              </SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-4">
              <ExpenseForm
                key={expense.id}
                expense={expense}
                items={formItems}
                members={members}
                labelSuggestions={labelSuggestions}
                currency={currency}
                timeZone={timeZone}
                currentMemberId={currentMemberId}
                onDone={close}
                onDirtyChange={(d) => {
                  dirty.current = d;
                }}
              />
              <div className="mt-6 border-t pt-4">
                <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                  <AlertDialogTrigger render={<Button variant="destructive" className="w-full" disabled={deleting} />}>
                    <Trash2Icon data-icon="inline-start" /> Delete expense
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
                      <AlertDialogDescription>
                        It will be removed from {expense.item.name} and from everyone&apos;s totals. This cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep it</AlertDialogCancel>
                      <AlertDialogAction
                        disabled={deleting}
                        variant="destructive"
                        onClick={() =>
                          startDelete(async () => {
                            const res = await runAction(() => deleteExpense(expense.id), ACTION_FAILED);
                            if (!res.ok) {
                              toast.error(res.error, { id: res.error });
                              return;
                            }
                            toast.success("Expense deleted");
                            setConfirmOpen(false);
                            onOpenChange(false);
                            // The row you opened is gone: don't leave focus on <body>.
                            focusPageHeading();
                          })
                        }
                      >
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
    <DiscardChangesDialog
      open={askDiscard}
      onKeep={() => setAskDiscard(false)}
      onDiscard={() => {
        setAskDiscard(false);
        close();
      }}
    />
    </>
  );
}
