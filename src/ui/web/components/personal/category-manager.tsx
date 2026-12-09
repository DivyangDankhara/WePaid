"use client";

import { useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { createCategory, deleteCategory, setCategoryArchived, updateCategory } from "@/interface/web/actions/personal";
import { EmojiInput } from "@/ui/web/components/app/emoji-input";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { Money } from "@/ui/web/components/app/money";
import { BudgetMeter, paceLabel } from "@/ui/web/components/personal/budget-meter";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/web/components/ui/alert-dialog";
import { Button } from "@/ui/web/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/web/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { Spinner } from "@/ui/web/components/ui/spinner";
import type { BudgetStatus } from "@wepaid/core/domain/budget";
import { CATEGORY_EMOJIS } from "@wepaid/core/domain/constants";
import { currencySymbol, formatMoney, toInputValue } from "@wepaid/core/domain/money";
import { categoryInput, type CategoryInput } from "@wepaid/core/application/validation";

export type ManagedCategory = {
  id: string;
  name: string;
  emoji: string;
  monthlyBudgetMinor: number | null;
  isArchived: boolean;
  spent: number;
  count: number;
  status: BudgetStatus | null;
};

export function CategoryManager({
  categories,
  currency,
  deletableIds = [],
}: {
  categories: ManagedCategory[];
  currency: string;
  /** Archived categories with no expenses: only these can be deleted; the rest stay archived for history. */
  deletableIds?: string[];
}) {
  const [editing, setEditing] = useState<ManagedCategory | "new" | null>(null);
  const [pending, start] = useTransition();
  // The dialog is opened from a row or the "New category" button, not a Trigger,
  // so tell it where focus goes back to when it closes.
  const returnFocus = useRef<HTMLElement | null>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState<ManagedCategory | null>(null);
  const open = (target: ManagedCategory | "new", opener: HTMLElement) => {
    returnFocus.current = opener;
    setEditing(target);
  };
  const active = categories.filter((c) => !c.isArchived);
  const archived = categories.filter((c) => c.isArchived);

  // A render function, not an inline component: an inline component is a new
  // type every render, which would remount every row (and drop focus).
  const row = (c: ManagedCategory) => (
    <li key={c.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <ItemEmoji emoji={c.emoji} size="sm" />
      <div className="min-w-0 flex-1">
        {/* Wraps instead of truncating: at 360px "Entertainment" would otherwise read "Entertai…". */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="min-w-0 text-sm font-medium break-words">{c.name}</span>
          <span className="tnum ml-auto shrink-0 text-sm">
            <Money minor={c.spent} currency={currency} className="font-semibold" />
            {c.monthlyBudgetMinor ? (
              <span className="text-muted-foreground">
                {" "}
                / <Money minor={c.monthlyBudgetMinor} currency={currency} />
              </span>
            ) : null}
          </span>
        </div>
        {c.status ? (
          <>
            <BudgetMeter status={c.status} currency={currency} label={`${c.name} budget`} size="sm" className="mt-1.5" />
            {/* The pace in words too, so being over budget is never shown by colour alone. */}
            <div className="mt-1 flex justify-between text-xs text-muted-foreground">
              <span className={c.status.pace === "over" ? "font-medium text-negative" : undefined}>{paceLabel(c.status)}</span>
              <span>
                {c.status.remaining >= 0
                  ? `${formatMoney(c.status.remaining, currency)} left`
                  : `${formatMoney(-c.status.remaining, currency)} over`}
              </span>
            </div>
          </>
        ) : (
          <div className="mt-1 text-xs text-muted-foreground">
            {c.count} expense{c.count === 1 ? "" : "s"} this month · no budget
          </div>
        )}
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.name}`} onClick={(e) => open(c, e.currentTarget)}>
          <PencilIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={c.isArchived ? `Unarchive ${c.name}` : `Archive ${c.name}`}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await setCategoryArchived(c.id, !c.isArchived);
              if (!res.ok) {
                toast.error(res.error);
                return;
              }
              toast.success(c.isArchived ? `${c.name} is back` : `${c.name} archived`);
              // The row moves lists, taking the focused button with it.
              newButton.current?.focus();
            })
          }
        >
          {c.isArchived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
        </Button>
        {c.isArchived && deletableIds.includes(c.id) ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${c.name}`} disabled={pending} onClick={() => setDeleting(c)}>
            <Trash2Icon />
          </Button>
        ) : null}
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <ul className="divide-y">
        {active.map(row)}
      </ul>
      <Button ref={newButton} variant="outline" className="self-start" onClick={(e) => open("new", e.currentTarget)}>
        <PlusIcon data-icon="inline-start" /> New category
      </Button>
      {archived.length ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground select-none hover:text-foreground">
            {archived.length} archived
          </summary>
          <ul className="mt-3 divide-y opacity-70">
            {archived.map(row)}
          </ul>
        </details>
      ) : null}

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent finalFocus={newButton}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>It has no expenses, so nothing else changes. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={() => {
                const target = deleting;
                if (!target) return;
                start(async () => {
                  const res = await deleteCategory(target.id);
                  if (!res.ok) toast.error(res.error);
                  else toast.success(`${target.name} deleted`);
                  setDeleting(null);
                });
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CategoryDialog
        key={editing === "new" ? "new" : editing?.id ?? "closed"}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        category={editing && editing !== "new" ? editing : undefined}
        currency={currency}
        // Back to what opened it, or to "New category" if that is gone.
        finalFocus={() => (returnFocus.current?.isConnected ? returnFocus.current : newButton.current)}
      />
    </div>
  );
}

function CategoryDialog({
  open,
  onOpenChange,
  category,
  currency,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: ManagedCategory;
  currency: string;
  finalFocus: () => HTMLElement | null;
}) {
  const isEdit = !!category;
  const form = useForm<CategoryInput>({
    resolver: zodResolver(categoryInput),
    defaultValues: {
      name: category?.name ?? "",
      emoji: category?.emoji ?? "📦",
      monthlyBudget: category?.monthlyBudgetMinor != null ? toInputValue(category.monthlyBudgetMinor, currency) : "",
    },
  });
  const emoji = useWatch({ control: form.control, name: "emoji" });

  const onSubmit = form.handleSubmit(async (values) => {
    const res = isEdit ? await updateCategory(category.id, values) : await createCategory(values);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(isEdit ? "Category updated" : `${values.name} added`);
    onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${category.name}` : "New category"}</DialogTitle>
          <DialogDescription>A monthly budget is optional — set one and the category gets a meter.</DialogDescription>
        </DialogHeader>
        <form id="category-form" onSubmit={onSubmit} noValidate className="px-4">
          <FieldGroup>
            <div className="flex items-start gap-3">
              <Controller
                control={form.control}
                name="emoji"
                render={({ field, fieldState }) => (
                  <Field className="w-auto shrink-0" data-invalid={!!fieldState.error}>
                    <FieldLabel htmlFor="cat-emoji">Icon</FieldLabel>
                    <EmojiInput
                      id="cat-emoji"
                      size="md"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      invalid={!!fieldState.error}
                      describedBy="cat-emoji-hint"
                    />
                  </Field>
                )}
              />
              <Field className="min-w-0 flex-1" data-invalid={!!form.formState.errors.name}>
                <FieldLabel htmlFor="cat-name">Name</FieldLabel>
                <Input id="cat-name" autoFocus placeholder="Coffee, Gym, Kids…" {...form.register("name")} />
                <FieldError errors={[form.formState.errors.name]} />
              </Field>
            </div>
            <div className="-mt-2 flex flex-wrap gap-1" role="listbox" aria-label="Pick an icon" aria-describedby="cat-emoji-hint">
              {CATEGORY_EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  role="option"
                  aria-selected={emoji === e}
                  onClick={() => form.setValue("emoji", e, { shouldDirty: true })}
                  className={cn(
                    "size-8 rounded-lg text-lg leading-none transition-colors hover:bg-muted",
                    emoji === e && "bg-foreground text-background hover:bg-foreground",
                  )}
                >
                  {e}
                </button>
              ))}
            </div>
            <FieldDescription id="cat-emoji-hint" className="-mt-3">
              Or tap the tile and type any emoji.
            </FieldDescription>
            <Field data-invalid={!!form.formState.errors.monthlyBudget}>
              <FieldLabel htmlFor="cat-budget">Monthly budget</FieldLabel>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
                  {currencySymbol(currency)}
                </span>
                <Input id="cat-budget" inputMode="decimal" className="pl-7" placeholder="No budget" {...form.register("monthlyBudget")} />
              </div>
              <FieldDescription>Leave empty to just track without a limit.</FieldDescription>
              <FieldError errors={[form.formState.errors.monthlyBudget]} />
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? <Spinner /> : null}
            {isEdit ? "Save" : "Add category"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
