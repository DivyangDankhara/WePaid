"use client";

import { useRef, useState, useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteExpense } from "@/interface/web/actions/expenses";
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

type Props = {
  expense: (ExistingExpense & { item: { name: string } }) | null;
  onOpenChange: (open: boolean) => void;
  items: FormItem[];
  members: FormMember[];
  labelSuggestions: Record<string, string[]>;
  currency: string;
  currentMemberId: string;
};

export function ExpenseSheet({ expense, onOpenChange, items, members, labelSuggestions, currency, currentMemberId }: Props) {
  const [deleting, startDelete] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Open on the title, not the amount: tapping a row to look at it shouldn't pop the keyboard.
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Editing an expense on an archived item must still show that item as an option.
  const formItems = expense && !items.some((i) => i.id === expense.itemId)
    ? [...items, { id: expense.itemId, name: expense.item.name, emoji: "📦", isArchived: true }]
    : items;

  return (
    <Sheet open={!!expense} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full scroll-pb-24 overflow-y-auto sm:max-w-md" initialFocus={titleRef}>
        {expense ? (
          <>
            <SheetHeader className="pr-12">
              <SheetTitle ref={titleRef} tabIndex={-1} className="outline-none">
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
                currentMemberId={currentMemberId}
                onDone={() => onOpenChange(false)}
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
                        variant="destructive"
                        onClick={() =>
                          startDelete(async () => {
                            const res = await deleteExpense(expense.id);
                            if (!res.ok) {
                              toast.error(res.error);
                              return;
                            }
                            toast.success("Expense deleted");
                            setConfirmOpen(false);
                            onOpenChange(false);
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
  );
}
