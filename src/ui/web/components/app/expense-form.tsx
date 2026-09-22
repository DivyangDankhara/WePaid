"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { cn } from "cn";
import { createExpense, updateExpense } from "@/interface/web/actions/expenses";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { Textarea } from "@/ui/web/components/ui/textarea";
import { todayISO } from "@/domain/dates";
import { currencySymbol, formatMoney, toInputValue, toMinor } from "@/domain/money";
import { expenseInput, type ExpenseInput } from "@/application/validation";

export type FormItem = { id: string; name: string; emoji: string; isArchived: boolean };
export type FormMember = { id: string; displayName: string; color: string };
export type ExistingExpense = {
  id: string;
  itemId: string;
  paidByMemberId: string;
  amountMinor: number;
  date: string;
  label: string | null;
  note: string | null;
};

type Props = {
  items: FormItem[];
  members: FormMember[];
  labelSuggestions: Record<string, string[]>;
  currency: string;
  currentMemberId: string;
  expense?: ExistingExpense;
  defaultItemId?: string;
  /** Where to go after a successful create. Defaults to the item page. */
  redirectTo?: string;
  onDone?: () => void;
};

export function ExpenseForm({
  items,
  members,
  labelSuggestions,
  currency,
  currentMemberId,
  expense,
  defaultItemId,
  redirectTo,
  onDone,
}: Props) {
  const router = useRouter();
  const isEdit = !!expense;
  const [showNote, setShowNote] = useState(!!expense?.note);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<ExpenseInput>({
    resolver: zodResolver(expenseInput),
    defaultValues: {
      itemId: expense?.itemId ?? defaultItemId ?? (items.length === 1 ? items[0].id : ""),
      paidByMemberId: expense?.paidByMemberId ?? currentMemberId,
      amount: expense ? toInputValue(expense.amountMinor, currency) : "",
      date: expense?.date ?? "",
      label: expense?.label ?? "",
      note: expense?.note ?? "",
    },
  });

  // "Today" comes from the device, not the server, and only after mount (no hydration mismatch).
  useEffect(() => {
    if (!form.getValues("date")) form.setValue("date", todayISO());
  }, [form]);

  const itemId = useWatch({ control: form.control, name: "itemId" });
  const amount = useWatch({ control: form.control, name: "amount" });
  const label = useWatch({ control: form.control, name: "label" });
  const suggestions = (labelSuggestions[itemId] ?? []).slice(0, 8);
  const selectedItem = items.find((i) => i.id === itemId);
  const previewMinor = toMinor(amount ?? "", currency);

  async function submit(values: ExpenseInput, stay: boolean) {
    setServerError(null);
    const res = isEdit ? await updateExpense(expense.id, values) : await createExpense(values);
    if (!res.ok) {
      setServerError(res.error);
      for (const [field, msgs] of Object.entries(res.fieldErrors ?? {})) {
        if (msgs?.[0]) form.setError(field as keyof ExpenseInput, { message: msgs[0] });
      }
      return;
    }
    const money = formatMoney(toMinor(values.amount, currency) ?? 0, currency);
    toast.success(isEdit ? `Updated ${money}` : `${money} added to ${selectedItem?.name ?? "item"}`);
    if (isEdit) {
      onDone?.();
      return;
    }
    if (stay) {
      form.reset({ ...values, amount: "", label: "", note: "" });
      setShowNote(false);
      form.setFocus("amount");
      return;
    }
    router.push(redirectTo ?? `/items/${values.itemId}`);
  }

  const busy = form.formState.isSubmitting;

  return (
    <form
      onSubmit={form.handleSubmit((v) => submit(v, false))}
      noValidate
      className="flex flex-col gap-6"
    >
      {/* Amount */}
      <Controller
        control={form.control}
        name="amount"
        render={({ field, fieldState }) => (
          <Field data-invalid={!!fieldState.error}>
            <FieldLabel htmlFor="amount" className="sr-only">
              Amount
            </FieldLabel>
            <div className="flex items-baseline gap-2 border-b-2 border-border pb-2 transition-colors focus-within:border-foreground">
              <span className="text-3xl font-medium text-muted-foreground">{currencySymbol(currency)}</span>
              <input
                id="amount"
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
                className="tnum min-w-0 flex-1 bg-transparent text-5xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground/40"
              />
            </div>
            {fieldState.error || previewMinor ? (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <FieldError errors={[fieldState.error]} className="text-xs" />
                <span className="tnum ml-auto">{previewMinor ? formatMoney(previewMinor, currency) : ""}</span>
              </div>
            ) : null}
          </Field>
        )}
      />

      <FieldGroup>
        {/* Item */}
        <Controller
          control={form.control}
          name="itemId"
          render={({ field, fieldState }) => (
            <Field data-invalid={!!fieldState.error}>
              <FieldLabel>What was it for?</FieldLabel>
              <div role="radiogroup" aria-label="Item" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {items.map((it) => {
                  const selected = field.value === it.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => field.onChange(it.id)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center text-xs font-medium transition-all",
                        selected
                          ? "border-foreground bg-foreground text-background shadow-sm"
                          : "border-border bg-card hover:bg-muted/60",
                        it.isArchived && "opacity-60",
                      )}
                    >
                      <span className="text-2xl leading-none">{it.emoji}</span>
                      <span className="w-full truncate">{it.name}</span>
                    </button>
                  );
                })}
              </div>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        {/* Label */}
        <Field data-invalid={!!form.formState.errors.label}>
          <FieldLabel htmlFor="label">
            Label <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Input id="label" placeholder="Fuel, Service, Groceries…" autoComplete="off" {...form.register("label")} />
          {suggestions.length ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {suggestions.map((s) => {
                const active = (label ?? "").trim().toLowerCase() === s.toLowerCase();
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => form.setValue("label", active ? "" : s, { shouldDirty: true })}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      active ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted/60",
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

        {/* Paid by + date */}
        <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
          <Controller
            control={form.control}
            name="paidByMemberId"
            render={({ field, fieldState }) => (
              <Field data-invalid={!!fieldState.error}>
                <FieldLabel>Who paid?</FieldLabel>
                <div role="radiogroup" aria-label="Paid by" className="flex flex-wrap gap-2">
                  {members.map((m) => {
                    const selected = field.value === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => field.onChange(m.id)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-medium transition-all",
                          selected ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted/60",
                        )}
                      >
                        <MemberAvatar name={m.displayName} color={m.color} size="sm" />
                        {m.id === currentMemberId ? "Me" : m.displayName}
                      </button>
                    );
                  })}
                </div>
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Field data-invalid={!!form.formState.errors.date} className="sm:w-44">
            <FieldLabel htmlFor="date">When?</FieldLabel>
            <Input id="date" type="date" max={todayISO()} {...form.register("date")} />
            <FieldError errors={[form.formState.errors.date]} />
          </Field>
        </div>

        {/* Note */}
        {showNote ? (
          <Field data-invalid={!!form.formState.errors.note}>
            <FieldLabel htmlFor="note">Note</FieldLabel>
            <Textarea id="note" rows={2} placeholder="Anything worth remembering" {...form.register("note")} />
            <FieldError errors={[form.formState.errors.note]} />
          </Field>
        ) : (
          <button
            type="button"
            onClick={() => setShowNote(true)}
            className="self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            + Add a note
          </button>
        )}

        {serverError ? <FieldError>{serverError}</FieldError> : null}
      </FieldGroup>

      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button type="submit" size="lg" disabled={busy} className="flex-1">
          {busy ? <Spinner /> : null}
          {isEdit ? "Save changes" : "Add expense"}
        </Button>
        {!isEdit ? (
          <Button
            type="button"
            size="lg"
            variant="outline"
            disabled={busy}
            onClick={form.handleSubmit((v) => submit(v, true))}
          >
            Save & add another
          </Button>
        ) : null}
      </div>
    </form>
  );
}
