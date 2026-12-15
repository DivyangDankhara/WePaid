"use client";

import { EARLIEST_ENTRY_DATE } from "@wepaid/core/domain/constants";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { cn } from "cn";
import { createPersonalExpense, updatePersonalExpense } from "@/interface/web/actions/personal";
import { FormActions } from "@/ui/web/components/app/form-actions";
import { handleRadioGroupKeyDown, radioTabIndex } from "@/ui/web/components/app/radio-group-keys";
import { AmountPreview, amountTextSize } from "@/ui/web/components/app/amount-field-extras";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { Textarea } from "@/ui/web/components/ui/textarea";
import { useToday } from "@/ui/web/lib/use-today";
import { todayISO } from "@wepaid/core/domain/dates";
import { currencySymbol, formatMoney, toInputValue, toMinor } from "@wepaid/core/domain/money";
import { personalExpenseInput, type PersonalExpenseInput, TEXT_LIMITS } from "@wepaid/core/application/validation";
import { runAction } from "@/ui/web/lib/run-action";

export type FormCategory = { id: string; name: string; emoji: string; isArchived: boolean };
export type ExistingPersonalExpense = {
  id: string;
  categoryId: string;
  amountMinor: number;
  date: string;
  label: string | null;
  note: string | null;
};

type Props = {
  categories: FormCategory[];
  labelSuggestions: Record<string, string[]>;
  currency: string;
  expense?: ExistingPersonalExpense;
  defaultCategoryId?: string;
  /** Carried over from the household form by the ledger switch. */
  defaultAmount?: string;
  defaultDate?: string;
  defaultLabel?: string;
  redirectTo?: string;
  onDone?: () => void;
  /** Told whenever the form gains or loses unsaved changes (edit sheets ask before discarding them). */
  onDirtyChange?: (dirty: boolean) => void;
};

export function PersonalExpenseForm({ categories, labelSuggestions, currency, expense, defaultCategoryId, defaultAmount, defaultDate, defaultLabel, redirectTo, onDone, onDirtyChange }: Props) {
  const router = useRouter();
  const ids = useId();
  const isEdit = !!expense;
  const [showNote, setShowNote] = useState(!!expense?.note);
  const [serverError, setServerError] = useState<string | null>(null);

  const today = useToday();
  const form = useForm<PersonalExpenseInput>({
    resolver: zodResolver(personalExpenseInput),
    defaultValues: {
      categoryId: expense?.categoryId ?? defaultCategoryId ?? "",
      amount: expense ? toInputValue(expense.amountMinor, currency) : (defaultAmount ?? ""),
      date: expense?.date ?? defaultDate ?? "",
      label: expense?.label ?? defaultLabel ?? "",
      note: expense?.note ?? "",
    },
  });

  useEffect(() => {
    if (!form.getValues("date")) form.setValue("date", todayISO());
  }, [form]);

  // Keep the chips where they were for the life of the form ("Save & add
  // another" refreshes the page with categories re-sorted by recency).
  const [chipOrder] = useState(() => categories.map((c) => c.id));
  const rank = (id: string) => (chipOrder.includes(id) ? chipOrder.indexOf(id) : chipOrder.length);
  const chipCategories = [...categories].sort((a, b) => rank(a.id) - rank(b.id));

  const categoryId = useWatch({ control: form.control, name: "categoryId" });
  const amount = useWatch({ control: form.control, name: "amount" });
  const label = useWatch({ control: form.control, name: "label" });
  const suggestions = (labelSuggestions[categoryId] ?? []).slice(0, 8);
  const selected = categories.find((c) => c.id === categoryId);

  /** Set once a save succeeded and the page is moving on: keeps the button busy until it has gone. */
  const [leaving, setLeaving] = useState(false);

  async function submit(values: PersonalExpenseInput, stay: boolean) {
    setServerError(null);
    const res = isEdit ? await runAction(() => updatePersonalExpense(expense.id, values)) : await runAction(() => createPersonalExpense(values));
    if (!res.ok) {
      setServerError(res.error);
      for (const [field, msgs] of Object.entries(res.fieldErrors ?? {})) {
        if (msgs?.[0]) form.setError(field as keyof PersonalExpenseInput, { message: msgs[0] });
      }
      return;
    }
    const money = formatMoney(toMinor(values.amount, currency) ?? 0, currency);
    toast.success(isEdit ? `Updated ${money}` : `${money} on ${selected?.name ?? "category"}`);
    if (isEdit) {
      onDone?.();
      return;
    }
    if (stay) {
      // Clear what was just saved, but keep anything typed while the save was on its way.
      const typed = form.getValues();
      const keep = (key: "amount" | "label" | "note") => (typed[key] !== values[key] ? (typed[key] ?? "") : "");
      form.reset({ ...values, amount: keep("amount"), label: keep("label"), note: keep("note") });
      setShowNote(false);
      // After the reset has rendered: straight after it the field's ref isn't registered yet.
      // Back to the top first, so the next amount isn't left half under the header or a toast.
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0 });
        form.setFocus("amount");
      });
      return;
    }
    setLeaving(true);
    router.push(redirectTo ?? "/me");
  }

  const busy = form.formState.isSubmitting || leaving;
  // Which button was pressed, so its own spinner turns (not the other one's).
  const [pressed, setPressed] = useState<"add" | "another">("add");
  const dirty = form.formState.isDirty;
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  return (
    <form onSubmit={(event) => {
        setPressed("add");
        return form.handleSubmit((v) => submit(v, false))(event);
      }} noValidate className="flex flex-col gap-6">
      <Controller
        control={form.control}
        name="amount"
        render={({ field, fieldState }) => (
          <Field data-invalid={!!fieldState.error}>
            <FieldLabel htmlFor="p-amount" className="sr-only">
              Amount
            </FieldLabel>
            <div className="flex items-baseline gap-2 border-b-2 border-input pb-2 transition-colors focus-within:border-foreground">
              <span className="text-3xl font-medium text-muted-foreground">{currencySymbol(currency)}</span>
              <input
                id="p-amount"
                ref={field.ref}
                name={field.name}
                value={field.value ?? ""}
                onChange={field.onChange}
                onBlur={field.onBlur}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                autoFocus={!isEdit}
                placeholder="0"
                aria-invalid={!!fieldState.error}
                className={cn("tnum min-w-0 flex-1 bg-transparent font-semibold tracking-tight placeholder:text-muted-foreground", amountTextSize(field.value))}
              />
            </div>
            <AmountPreview value={amount} currency={currency} error={fieldState.error} />
          </Field>
        )}
      />

      <FieldGroup>
        <Controller
          control={form.control}
          name="categoryId"
          render={({ field, fieldState }) => (
            <Field data-invalid={!!fieldState.error}>
              <FieldLabel id={`${ids}-category`}>Category</FieldLabel>
              <div
                role="radiogroup"
                aria-labelledby={`${ids}-category`}
                className="grid grid-cols-3 gap-2 @md:grid-cols-4"
                onKeyDown={(e) => handleRadioGroupKeyDown(e, chipCategories.map((c) => c.id), field.value || undefined, field.onChange)}
              >
                {chipCategories.map((c, index) => {
                  const on = field.value === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      tabIndex={radioTabIndex(on, index, chipCategories.some((x) => x.id === field.value))}
                      onClick={() => field.onChange(c.id)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center text-xs font-medium transition-all",
                        on ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-card hover:bg-muted/60",
                        // Archived: a dashed edge and the word, not faded text.
                        c.isArchived && "border-dashed",
                      )}
                    >
                      <span aria-hidden className="text-2xl leading-none">{c.emoji}</span>
                      <span className="line-clamp-2 w-full break-words">{c.name}</span>
                      {c.isArchived ? <span className="text-[0.75rem] font-normal">archived</span> : null}
                    </button>
                  );
                })}
              </div>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        <Field data-invalid={!!form.formState.errors.label}>
          <FieldLabel htmlFor="p-label">
            What was it? <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Input id="p-label" maxLength={TEXT_LIMITS.label} placeholder="Swiggy, Metro, Netflix…" autoComplete="off" {...form.register("label")} />
          {suggestions.length ? (
            <div role="group" aria-label="Suggested labels" className="flex flex-wrap gap-1.5 pt-1">
              {suggestions.map((s) => {
                const active = (label ?? "").trim().toLowerCase() === s.toLowerCase();
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() => form.setValue("label", active ? "" : s, { shouldDirty: true })}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors touch:min-h-11 touch:px-3.5",
                      active ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted/60",
                    )}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          ) : null}
          <FieldError errors={[form.formState.errors.label]} />
        </Field>

        <Field data-invalid={!!form.formState.errors.date} className="@md:w-44">
          <FieldLabel htmlFor="p-date">When?</FieldLabel>
          <Input id="p-date" type="date" min={EARLIEST_ENTRY_DATE} max={today} {...form.register("date")} />
          <FieldError errors={[form.formState.errors.date]} />
        </Field>

        {showNote ? (
          <Field data-invalid={!!form.formState.errors.note}>
            <FieldLabel htmlFor="p-note">Note</FieldLabel>
            <Textarea id="p-note" maxLength={TEXT_LIMITS.note} rows={2} {...form.register("note")} />
            <FieldError errors={[form.formState.errors.note]} />
          </Field>
        ) : (
          <button
            type="button"
            onClick={() => {
              setShowNote(true);
              requestAnimationFrame(() => form.setFocus("note"));
            }}
            className="self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline touch:-my-3 touch:inline-flex touch:min-h-11 touch:items-center"
          >
            + Add a note
          </button>
        )}

        {serverError ? <FieldError>{serverError}</FieldError> : null}
      </FieldGroup>

      {/* Editing only happens in the sheet. */}
      <FormActions inSheet={isEdit}>
        <Button type="submit" size="lg" disabled={busy} className="h-11 lg:h-9">
          {busy && pressed === "add" ? <Spinner /> : null}
          {isEdit ? "Save changes" : "Add expense"}
        </Button>
        {!isEdit ? (
          <Button
            type="button"
            size="lg"
            variant="outline"
            disabled={busy}
            onClick={(event) => {
              setPressed("another");
              return form.handleSubmit((v) => submit(v, true))(event);
            }}
            className="h-11 lg:h-9"
          >
            {busy && pressed === "another" ? <Spinner /> : null}
            Save & add another
          </Button>
        ) : null}
      </FormActions>
    </form>
  );
}
