"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { createCategory, deleteCategory, setCategoryArchived, updateCategory } from "@/interface/web/actions/personal";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { Money } from "@/ui/web/components/app/money";
import { BudgetMeter } from "@/ui/web/components/personal/budget-meter";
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
import type { BudgetStatus } from "@/domain/budget";
import { CATEGORY_EMOJIS } from "@/domain/constants";
import { currencySymbol, toInputValue } from "@/domain/money";
import { categoryInput, type CategoryInput } from "@/application/validation";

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

export function CategoryManager({ categories, currency }: { categories: ManagedCategory[]; currency: string }) {
  const [editing, setEditing] = useState<ManagedCategory | "new" | null>(null);
  const [pending, start] = useTransition();
  const active = categories.filter((c) => !c.isArchived);
  const archived = categories.filter((c) => c.isArchived);

  const Row = ({ c }: { c: ManagedCategory }) => (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <ItemEmoji emoji={c.emoji} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium">{c.name}</span>
          <span className="tnum shrink-0 text-sm">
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
          <BudgetMeter status={c.status} size="sm" className="mt-1.5" />
        ) : (
          <div className="mt-1 text-xs text-muted-foreground">
            {c.count} expense{c.count === 1 ? "" : "s"} this month · no budget
          </div>
        )}
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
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
              if (!res.ok) toast.error(res.error);
            })
          }
        >
          {c.isArchived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
        </Button>
        {c.isArchived ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete ${c.name}`}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await deleteCategory(c.id);
                if (!res.ok) toast.error(res.error);
                else toast.success(`${c.name} deleted`);
              })
            }
          >
            <Trash2Icon />
          </Button>
        ) : null}
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <ul className="divide-y">
        {active.map((c) => (
          <Row key={c.id} c={c} />
        ))}
      </ul>
      <Button variant="outline" className="self-start" onClick={() => setEditing("new")}>
        <PlusIcon data-icon="inline-start" /> New category
      </Button>
      {archived.length ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground select-none hover:text-foreground">
            {archived.length} archived
          </summary>
          <ul className="mt-3 divide-y opacity-70">
            {archived.map((c) => (
              <Row key={c.id} c={c} />
            ))}
          </ul>
        </details>
      ) : null}

      <CategoryDialog
        key={editing === "new" ? "new" : editing?.id ?? "closed"}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        category={editing && editing !== "new" ? editing : undefined}
        currency={currency}
      />
    </div>
  );
}

function CategoryDialog({
  open,
  onOpenChange,
  category,
  currency,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: ManagedCategory;
  currency: string;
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${category.name}` : "New category"}</DialogTitle>
          <DialogDescription>A monthly budget is optional — set one and the category gets a meter.</DialogDescription>
        </DialogHeader>
        <form id="category-form" onSubmit={onSubmit} noValidate className="px-4">
          <FieldGroup>
            <div className="flex items-start gap-3">
              <Field className="w-auto shrink-0" data-invalid={!!form.formState.errors.emoji}>
                <FieldLabel htmlFor="cat-emoji">Icon</FieldLabel>
                <Input id="cat-emoji" className="size-12 p-0 text-center text-2xl" aria-label="Emoji" {...form.register("emoji")} />
              </Field>
              <Field className="flex-1" data-invalid={!!form.formState.errors.name}>
                <FieldLabel htmlFor="cat-name">Name</FieldLabel>
                <Input id="cat-name" autoFocus placeholder="Coffee, Gym, Kids…" {...form.register("name")} />
                <FieldError errors={[form.formState.errors.name]} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-1" role="listbox" aria-label="Pick an emoji">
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
