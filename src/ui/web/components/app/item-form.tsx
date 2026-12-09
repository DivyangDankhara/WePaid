"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { cn } from "cn";
import { createItem, updateItem } from "@/interface/web/actions/items";
import { isActionRedirect } from "@/ui/web/components/app/action-redirect";
import { EmojiInput } from "@/ui/web/components/app/emoji-input";
import { FormActions } from "@/ui/web/components/app/form-actions";
import { handleRadioGroupKeyDown, radioTabIndex } from "@/ui/web/components/app/radio-group-keys";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { Textarea } from "@/ui/web/components/ui/textarea";
import { useToday } from "@/ui/web/lib/use-today";
import { ITEM_CATEGORIES, ITEM_CATEGORY_META, ITEM_EMOJIS, type ItemCategory } from "@wepaid/core/domain/constants";
import { currencySymbol, toInputValue } from "@wepaid/core/domain/money";
import { itemInput, type ItemInput } from "@wepaid/core/application/validation";
import { runAction } from "@/ui/web/lib/run-action";

export type ExistingItem = {
  id: string;
  name: string;
  category: ItemCategory;
  emoji: string;
  purchasePriceMinor: number | null;
  purchaseDate: string | null;
  notes: string | null;
};

export function ItemForm({
  item,
  currency,
  redirectTo,
  then,
}: {
  item?: ExistingItem;
  currency: string;
  /** After a successful edit, navigate here (create redirects server-side). */
  redirectTo?: string;
  /** After a create, go on to add an expense for the new item instead of opening it. */
  then?: "expense";
}) {
  const router = useRouter();
  const isEdit = !!item;
  const [serverError, setServerError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(!!(item?.purchasePriceMinor || item?.purchaseDate || item?.notes));

  const today = useToday();
  const form = useForm<ItemInput>({
    resolver: zodResolver(itemInput),
    defaultValues: {
      name: item?.name ?? "",
      category: item?.category ?? "vehicle",
      emoji: item?.emoji ?? ITEM_CATEGORY_META.vehicle.defaultEmoji,
      purchasePrice: item?.purchasePriceMinor != null ? toInputValue(item.purchasePriceMinor, currency) : "",
      purchaseDate: item?.purchaseDate ?? "",
      notes: item?.notes ?? "",
    },
  });

  const category = useWatch({ control: form.control, name: "category" });
  const emoji = useWatch({ control: form.control, name: "emoji" });

  function pickType(c: ItemCategory) {
    form.setValue("category", c, { shouldDirty: true, shouldValidate: true });
    // Swap the default emoji only if the user hasn't picked their own.
    const current = form.getValues("emoji");
    const defaults = Object.values(ITEM_CATEGORY_META).map((m) => m.defaultEmoji);
    if (!current || defaults.includes(current)) form.setValue("emoji", ITEM_CATEGORY_META[c].defaultEmoji);
  }

  /** Set once a save succeeded and the page is moving on: keeps the button busy until it has gone. */
  const [leaving, setLeaving] = useState(false);

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    let res;
    try {
      res = isEdit ? await runAction(() => updateItem(item.id, values)) : await runAction(() => createItem(values, then));
    } catch (error) {
      // A successful create redirects (to the item, or on to add an expense).
      if (isEdit || !isActionRedirect(error)) throw error;
      setLeaving(true);
      toast.success(`${values.name} added`);
      return;
    }
    // createItem redirects on success, so a returned value here is always a failure for create.
    if (res && !res.ok) {
      setServerError(res.error);
      for (const [field, msgs] of Object.entries(res.fieldErrors ?? {})) {
        if (msgs?.[0]) form.setError(field as keyof ItemInput, { message: msgs[0] });
      }
      return;
    }
    if (isEdit) {
      toast.success("Item updated");
      if (redirectTo) {
        setLeaving(true);
        router.push(redirectTo);
      }
    }
  });

  const busy = form.formState.isSubmitting || leaving;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <FieldGroup>
        <div className="flex items-start gap-3">
          <Controller
            control={form.control}
            name="emoji"
            render={({ field, fieldState }) => (
              <Field className="w-auto shrink-0" data-invalid={!!fieldState.error}>
                <FieldLabel htmlFor="emoji">Icon</FieldLabel>
                <EmojiInput
                  id="emoji"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={!!fieldState.error}
                  describedBy="emoji-hint"
                />
              </Field>
            )}
          />
          <Field data-invalid={!!form.formState.errors.name} className="min-w-0 flex-1">
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input id="name" placeholder="Car, Kitchen, Washing machine…" autoFocus={!isEdit} {...form.register("name")} />
            <FieldError errors={[form.formState.errors.name]} />
          </Field>
        </div>

        <FieldDescription id="emoji-hint" className="-mt-2">
          Pick an icon below, or tap the tile and type any emoji.
        </FieldDescription>
        <div className="-mt-2 flex flex-wrap gap-1.5" role="listbox" aria-label="Pick an icon">
          {ITEM_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              role="option"
              aria-selected={emoji === e}
              onClick={() => form.setValue("emoji", e, { shouldDirty: true })}
              className={cn(
                "size-9 rounded-lg text-xl leading-none transition-colors hover:bg-muted",
                emoji === e && "bg-foreground text-background hover:bg-foreground",
              )}
            >
              {e}
            </button>
          ))}
        </div>

        <Controller
          control={form.control}
          name="category"
          render={({ field, fieldState }) => (
            <Field data-invalid={!!fieldState.error}>
              <FieldLabel id="item-type-label">Type</FieldLabel>
              <div
                role="radiogroup"
                aria-labelledby="item-type-label"
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                onKeyDown={(e) => handleRadioGroupKeyDown(e, ITEM_CATEGORIES, field.value, pickType)}
              >
                {ITEM_CATEGORIES.map((c, index) => {
                  const meta = ITEM_CATEGORY_META[c];
                  const selected = field.value === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={radioTabIndex(selected, index, true)}
                      onClick={() => pickType(c)}
                      className={cn(
                        "flex flex-col items-start rounded-xl border p-3 text-left transition-all",
                        selected ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted/60",
                      )}
                    >
                      <span className="text-sm font-medium">{meta.label}</span>
                      <span className={cn("text-xs", selected ? "text-background/70" : "text-muted-foreground")}>{meta.description}</span>
                    </button>
                  );
                })}
              </div>
              <FieldDescription>Sets the starter labels: {ITEM_CATEGORY_META[category].labels.slice(0, 4).join(", ")}…</FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        {showMore ? (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.purchasePrice}>
                <FieldLabel htmlFor="purchasePrice">Purchase price</FieldLabel>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
                    {currencySymbol(currency)}
                  </span>
                  <Input id="purchasePrice" inputMode="decimal" className="pl-7" placeholder="0" {...form.register("purchasePrice")} />
                </div>
                <FieldError errors={[form.formState.errors.purchasePrice]} />
              </Field>
              <Field data-invalid={!!form.formState.errors.purchaseDate}>
                <FieldLabel htmlFor="purchaseDate">Bought on</FieldLabel>
                <Input id="purchaseDate" type="date" max={today} {...form.register("purchaseDate")} />
                <FieldError errors={[form.formState.errors.purchaseDate]} />
              </Field>
            </div>
            <FieldDescription className="-mt-3">Both optional. Together they turn running costs into a cost-of-ownership figure.</FieldDescription>
            <Field data-invalid={!!form.formState.errors.notes}>
              <FieldLabel htmlFor="notes">Notes</FieldLabel>
              <Textarea id="notes" rows={2} placeholder="Registration number, model, warranty ends…" {...form.register("notes")} />
              <FieldError errors={[form.formState.errors.notes]} />
            </Field>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setShowMore(true)}
            className="self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            + Purchase price, date and notes
          </button>
        )}

        {serverError ? <FieldError>{serverError}</FieldError> : null}
      </FieldGroup>

      <FormActions>
        <Button type="submit" size="lg" disabled={busy} className="h-11 flex-1 lg:h-9">
          {busy ? <Spinner /> : null}
          {isEdit ? "Save changes" : "Add item"}
        </Button>
      </FormActions>
    </form>
  );
}
