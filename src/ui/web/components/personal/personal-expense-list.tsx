"use client";

import { ACTION_FAILED, runAction } from "@/ui/web/lib/run-action";
import { useRef, useState, useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { deletePersonalExpense } from "@/interface/web/actions/personal";
import { DiscardChangesDialog } from "@/ui/web/components/app/discard-changes";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { Money } from "@/ui/web/components/app/money";
import { PersonalExpenseForm, type FormCategory } from "@/ui/web/components/personal/personal-expense-form";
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
import { formatDateFull, relativeDay } from "@wepaid/core/domain/dates";
import { focusPageHeading } from "@/ui/web/lib/focus-page";

export type ListPersonalExpense = {
  id: string;
  categoryId: string;
  amountMinor: number;
  date: string;
  label: string | null;
  note: string | null;
  category: { id: string; name: string; emoji: string };
};

type Props = {
  expenses: ListPersonalExpense[];
  categories: FormCategory[];
  labelSuggestions: Record<string, string[]>;
  currency: string;
  /** The household's zone, so "Today" means the same day on the server and in the browser. */
  timeZone?: string;
  className?: string;
};

export function PersonalExpenseList({ expenses, categories, labelSuggestions, currency, timeZone, className }: Props) {
  const [editing, setEditing] = useState<ListPersonalExpense | null>(null);
  const [deleting, startDelete] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Open on the title, not the amount: tapping a row to look at it shouldn't pop the keyboard.
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Unsaved edits: closing the sheet asks before throwing them away.
  const dirty = useRef(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const close = () => {
    dirty.current = false;
    setEditing(null);
  };
  const requestOpenChange = (open: boolean) => {
    if (open) return;
    if (dirty.current) return setAskDiscard(true);
    close();
  };

  const groups: { date: string; rows: ListPersonalExpense[]; total: number }[] = [];
  for (const e of expenses) {
    const g = groups[groups.length - 1];
    if (g && g.date === e.date) {
      g.rows.push(e);
      g.total += e.amountMinor;
    } else groups.push({ date: e.date, rows: [e], total: e.amountMinor });
  }

  const formCategories =
    editing && !categories.some((c) => c.id === editing.categoryId)
      ? [...categories, { id: editing.categoryId, name: editing.category.name, emoji: editing.category.emoji, isArchived: true }]
      : categories;

  return (
    <>
      <div className={cn("flex flex-col gap-5", className)}>
        {groups.map((g) => (
          <section key={g.date}>
            <header className="flex items-baseline justify-between px-1 pb-1.5 text-xs text-muted-foreground">
              <h3 id={`pday-${g.date}`} className="font-medium">
                {relativeDay(g.date, undefined, timeZone)}
              </h3>
              <Money minor={g.total} currency={currency} />
            </header>
            <ul aria-labelledby={`pday-${g.date}`} className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              {g.rows.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(e)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:-outline-offset-2"
                  >
                    <ItemEmoji emoji={e.category.emoji} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {e.label ?? e.category.name}
                        {e.note ? <span className="font-normal text-muted-foreground"> · {e.note}</span> : null}
                      </div>
                      {e.label ? <div className="truncate text-xs text-muted-foreground" title={e.category.name}>{e.category.name}</div> : null}
                    </div>
                    <Money minor={e.amountMinor} currency={currency} className="text-sm font-semibold" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <Sheet open={!!editing} onOpenChange={requestOpenChange}>
        <SheetContent side="right" className="w-full scroll-pb-24 overflow-y-auto sm:max-w-md" initialFocus={titleRef}>
          {editing ? (
            <>
              <SheetHeader className="pr-12">
                <SheetTitle ref={titleRef} tabIndex={-1}>
                  Edit expense
                </SheetTitle>
                <SheetDescription>
                  {editing.category.name} · {formatDateFull(editing.date)}
                </SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-4">
                <PersonalExpenseForm
                  key={editing.id}
                  expense={editing}
                  categories={formCategories}
                  labelSuggestions={labelSuggestions}
                  currency={currency}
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
                        <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep it</AlertDialogCancel>
                        <AlertDialogAction
                          disabled={deleting}
                          variant="destructive"
                          onClick={() =>
                            startDelete(async () => {
                              const res = await runAction(() => deletePersonalExpense(editing.id), ACTION_FAILED);
                              if (!res.ok) {
                                toast.error(res.error, { id: res.error });
                                return;
                              }
                              toast.success("Expense deleted");
                              setConfirmOpen(false);
                              close();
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
