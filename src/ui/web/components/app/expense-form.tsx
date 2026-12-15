"use client";

import { EARLIEST_ENTRY_DATE } from "@wepaid/core/domain/constants";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { cn } from "cn";
import { createExpense, updateExpense } from "@/interface/web/actions/expenses";
import { FormActions } from "@/ui/web/components/app/form-actions";
import { handleRadioGroupKeyDown, radioTabIndex } from "@/ui/web/components/app/radio-group-keys";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { AmountPreview, amountTextSize } from "@/ui/web/components/app/amount-field-extras";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { Textarea } from "@/ui/web/components/ui/textarea";
import { useToday } from "@/ui/web/lib/use-today";
import { todayISO } from "@wepaid/core/domain/dates";
import { currencySymbol, formatMoney, toInputValue, toMinor } from "@wepaid/core/domain/money";
import { expenseInput, type ExpenseInput, TEXT_LIMITS } from "@wepaid/core/application/validation";
import { runAction } from "@/ui/web/lib/run-action";

/** Item chips shown before "More items" (the most recently used first). */
const FIRST_ITEMS = 8;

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
  /** Empty = the whole household. */
  participantMemberIds?: string[];
  /** Names for the participants, so someone who has since left can still be shown. */
  participants?: { memberId: string; displayName: string; color: string }[];
  /** The payer's name, so a payer who has since left can still be shown (and kept). */
  paidBy?: { id: string; displayName: string; color: string };
};

type Props = {
  items: FormItem[];
  members: FormMember[];
  labelSuggestions: Record<string, string[]>;
  currency: string;
  currentMemberId: string;
  expense?: ExistingExpense;
  defaultItemId?: string;
  /** The household's zone: "today" (the default date and the latest one) is the household's. */
  timeZone?: string;
  /** Carried over from the personal form by the ledger switch. */
  defaultAmount?: string;
  defaultDate?: string;
  defaultLabel?: string;
  /** Where to go after a successful create. Defaults to the item page. */
  redirectTo?: string;
  onDone?: () => void;
  /** Told whenever the form gains or loses unsaved changes (edit sheets ask before discarding them). */
  onDirtyChange?: (dirty: boolean) => void;
};

export function ExpenseForm({
  items,
  members,
  labelSuggestions,
  currency,
  currentMemberId,
  expense,
  defaultItemId,
  timeZone,
  defaultAmount,
  defaultDate,
  defaultLabel,
  redirectTo,
  onDone,
  onDirtyChange,
}: Props) {
  const router = useRouter();
  const ids = useId();
  const isEdit = !!expense;
  const [showNote, setShowNote] = useState(!!expense?.note);
  const [serverError, setServerError] = useState<string | null>(null);

  /**
   * Who it was for. Everyone by default — the usual case — and no rows are
   * stored for that, so "the whole household" keeps meaning that as people
   * come and go. Narrow it when only some of you were there.
   */
  const allIds = members.map((m) => m.id);
  const wasEveryone = !expense?.participantMemberIds?.length;
  const [forWhom, setForWhomState] = useState<string[]>(wasEveryone ? allIds : expense!.participantMemberIds!);
  // The latest list, read by toggles: two quick taps before a re-render would otherwise both see the
  // old list, and together could untick the last person.
  const forWhomRef = useRef(forWhom);
  const setForWhom = (next: string[]) => {
    forWhomRef.current = next;
    setForWhomState(next);
  };
  // Compare who is in the set, not how many: a departed member on the list
  // makes it the same length as the active roster without being "everyone".
  const everyone = forWhom.length === allIds.length && allIds.every((id) => forWhom.includes(id));
  // People on this expense who have since left the household. They stay on it
  // (they really were there) and are shown so the list isn't silently wrong.
  const departed: FormMember[] = (expense?.participants ?? [])
    .filter((p) => !allIds.includes(p.memberId))
    .map((p) => ({ id: p.memberId, displayName: p.displayName, color: p.color }));
  // A payer who has since left stays a choice on their own expense: without it no chip was
  // selected, and once another was picked the real payer could not be put back.
  const formerPayer = expense?.paidBy && !allIds.includes(expense.paidBy.id) ? expense.paidBy : null;
  const payerChoices: (FormMember & { left?: boolean })[] = formerPayer ? [...members, { ...formerPayer, left: true }] : members;

  const today = useToday(timeZone);
  const form = useForm<ExpenseInput>({
    resolver: zodResolver(expenseInput),
    defaultValues: {
      // The most recently used item is the likeliest: preselected, and one tap to change if not.
      itemId: expense?.itemId ?? defaultItemId ?? items.find((i) => !i.isArchived)?.id ?? "",
      paidByMemberId: expense?.paidByMemberId ?? currentMemberId,
      amount: expense ? toInputValue(expense.amountMinor, currency) : (defaultAmount ?? ""),
      date: expense?.date ?? defaultDate ?? "",
      label: expense?.label ?? defaultLabel ?? "",
      note: expense?.note ?? "",
    },
  });

  // Said out loud (and shown) when someone tries to untick the last person, instead of nothing happening.
  const [needOne, setNeedOne] = useState(false);
  const [allItemsShown, setAllItemsShown] = useState(false);
  function toggleFor(memberId: string) {
    const current = forWhomRef.current;
    const next = current.includes(memberId) ? current.filter((id) => id !== memberId) : [...current, memberId];
    if (next.length === 0) return setNeedOne(true); // never leave it empty
    setNeedOne(false);
    setForWhom(next);
  }
  const onlyMe = forWhom.length === 1 && forWhom[0] === currentMemberId;

  // "Today" comes from the device, not the server, and only after mount (no hydration mismatch).
  useEffect(() => {
    if (!form.getValues("date")) form.setValue("date", todayISO(new Date(), timeZone));
  }, [form, timeZone]);

  // Keep the chips where they were for the life of the form: after "Save & add
  // another" the page refreshes with items re-sorted by recency, and a chip
  // jumping under the pointer invites a mis-tap.
  const [chipOrder] = useState(() => items.map((i) => i.id));
  const rank = (id: string) => (chipOrder.includes(id) ? chipOrder.indexOf(id) : chipOrder.length);
  const chipItems = [...items].sort((a, b) => rank(a.id) - rank(b.id));

  const itemId = useWatch({ control: form.control, name: "itemId" });
  const amount = useWatch({ control: form.control, name: "amount" });
  const label = useWatch({ control: form.control, name: "label" });
  const suggestions = (labelSuggestions[itemId] ?? []).slice(0, 8);
  const selectedItem = items.find((i) => i.id === itemId);

  /** Set once a save succeeded and the page is moving on: keeps the button busy until it has gone. */
  const [leaving, setLeaving] = useState(false);

  async function submit(values: ExpenseInput, stay: boolean) {
    setServerError(null);
    // Everyone → send nothing, so the expense stays "the whole household". On an
    // edit, nothing means "keep the list", so a change *to* everyone names the
    // active members, which the server stores as "the whole household" again.
    const participantMemberIds = !everyone ? forWhom : isEdit && !wasEveryone ? allIds : undefined;
    const payload: ExpenseInput = { ...values, participantMemberIds };
    const res = isEdit ? await runAction(() => updateExpense(expense.id, payload)) : await runAction(() => createExpense(payload));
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
    router.push(redirectTo ?? `/items/${values.itemId}`);
  }

  const busy = form.formState.isSubmitting || leaving;
  // Which button was pressed, so its own spinner turns (not the other one's).
  const [pressed, setPressed] = useState<"add" | "another">("add");
  const dirty = form.formState.isDirty;
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  return (
    <form
      onSubmit={(event) => {
        setPressed("add");
        return form.handleSubmit((v) => submit(v, false))(event);
      }}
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
            <div className="flex items-baseline gap-2 border-b-2 border-input pb-2 transition-colors focus-within:border-foreground">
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
                className={cn("tnum min-w-0 flex-1 bg-transparent font-semibold tracking-tight placeholder:text-muted-foreground", amountTextSize(field.value))}
              />
            </div>
            <AmountPreview value={amount} currency={currency} error={fieldState.error} />
          </Field>
        )}
      />

      <FieldGroup>
        {/* Item */}
        <Controller
          control={form.control}
          name="itemId"
          render={({ field, fieldState }) => {
            // The most recent items first; the rest behind "More items" so 20 items don't fill the
            // screen. The chosen item is always shown, even when it is one of the older ones.
            const chosen = chipItems.find((it) => it.id === field.value);
            const firstFew = chipItems.slice(0, FIRST_ITEMS);
            const visible = allItemsShown ? chipItems : chosen && !firstFew.includes(chosen) ? [...firstFew, chosen] : firstFew;
            const hidden = chipItems.length - visible.length;
            return (
            <Field data-invalid={!!fieldState.error}>
              <FieldLabel id={`${ids}-item`}>What was it for?</FieldLabel>
              <div
                role="radiogroup"
                aria-labelledby={`${ids}-item`}
                className="grid grid-cols-3 gap-2 @md:grid-cols-4"
                onKeyDown={(e) => handleRadioGroupKeyDown(e, visible.map((it) => it.id), field.value || undefined, field.onChange)}
              >
                {visible.map((it, index) => {
                  const selected = field.value === it.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={radioTabIndex(selected, index, visible.some((i) => i.id === field.value))}
                      onClick={() => field.onChange(it.id)}
                      title={it.name}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center text-xs font-medium transition-all",
                        selected
                          ? "border-primary bg-primary text-primary-foreground shadow-sm"
                          : "border-border bg-card hover:bg-muted/60",
                      )}
                    >
                      <span aria-hidden className="text-2xl leading-none">{it.emoji}</span>
                      <span className="line-clamp-2 w-full break-words">{it.name}</span>
                      {/* Said in words, not by fading the chip (which fought the selected style). */}
                      {it.isArchived ? <span className="text-[0.75rem] font-normal">archived</span> : null}
                    </button>
                  );
                })}
              </div>
              {hidden > 0 ? (
                <button
                  type="button"
                  onClick={() => setAllItemsShown(true)}
                  className="w-fit! text-sm font-medium underline-offset-4 hover:underline touch:-my-3 touch:inline-flex touch:min-h-11 touch:items-center"
                >
                  More items ({hidden})
                </button>
              ) : null}
              {!isEdit ? (
                <Link
                  href="/items/new?next=expense"
                  // `w-fit!`: the Field stretches direct children (`*:w-full`).
                  className="w-fit! text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline touch:-my-3 touch:inline-flex touch:min-h-11 touch:items-center"
                >
                  Not listed? Add an item
                </Link>
              ) : null}
              <FieldError errors={[fieldState.error]} />
            </Field>
            );
          }}
        />

        {/* Label */}
        <Field data-invalid={!!form.formState.errors.label}>
          <FieldLabel htmlFor="label">
            Label <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Input id="label" maxLength={TEXT_LIMITS.label} placeholder="Fuel, Service, Groceries…" autoComplete="off" {...form.register("label")} />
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

        {/* Paid by + date */}
        {/* Container queries, not viewport ones: in the 448px edit sheet the date must not squeeze the payers into a column. */}
        <div className="grid gap-5 @lg:grid-cols-[1fr_auto]">
          <Controller
            control={form.control}
            name="paidByMemberId"
            render={({ field, fieldState }) => (
              <Field data-invalid={!!fieldState.error}>
                <FieldLabel id={`${ids}-payer`}>Who paid?</FieldLabel>
                <div
                  role="radiogroup"
                  aria-labelledby={`${ids}-payer`}
                  className="flex flex-wrap gap-2"
                  onKeyDown={(e) => handleRadioGroupKeyDown(e, payerChoices.map((m) => m.id), field.value || undefined, field.onChange)}
                >
                  {payerChoices.map((m, index) => {
                    const selected = field.value === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        tabIndex={radioTabIndex(selected, index, payerChoices.some((x) => x.id === field.value))}
                        onClick={() => field.onChange(m.id)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-medium transition-all touch:min-h-11 touch:pl-1.5",
                          selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted/60",
                        )}
                      >
                        <MemberAvatar name={m.displayName} color={m.color} size="sm" />
                        {m.id === currentMemberId ? "Me" : m.displayName}
                        {m.left ? <span className="font-normal opacity-70"> (left)</span> : null}
                      </button>
                    );
                  })}
                </div>
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Field data-invalid={!!form.formState.errors.date} className="@lg:w-44">
            <FieldLabel htmlFor="date">When?</FieldLabel>
            <Input id="date" type="date" min={EARLIEST_ENTRY_DATE} max={today} {...form.register("date")} />
            <FieldError errors={[form.formState.errors.date]} />
          </Field>
        </div>

        {/* Who it was for — everyone unless you say otherwise */}
        <Field>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <FieldLabel id={`${ids}-for`}>Who was it for?</FieldLabel>
            {/* Shortcuts for the two common answers. aria-disabled, not disabled or hidden: the button
                you just pressed keeps focus instead of dropping it to the page. */}
            <span className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  if (onlyMe || !allIds.includes(currentMemberId)) return;
                  setNeedOne(false);
                  setForWhom([currentMemberId]);
                }}
                aria-disabled={onlyMe}
                className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline aria-disabled:cursor-default aria-disabled:no-underline aria-disabled:opacity-50 touch:-my-3 touch:min-h-11 touch:px-2"
              >
                Only me
              </button>
              <button
                type="button"
                onClick={() => {
                  if (everyone) return;
                  setNeedOne(false);
                  setForWhom(allIds);
                }}
                aria-disabled={everyone}
                className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline aria-disabled:cursor-default aria-disabled:no-underline aria-disabled:opacity-50 touch:-my-3 touch:min-h-11 touch:px-2"
              >
                Everyone
              </button>
            </span>
          </div>
          <div role="group" aria-labelledby={`${ids}-for`} className="flex flex-wrap gap-2">
            {[...members, ...departed].map((m) => {
              const on = forWhom.includes(m.id);
              const left = !allIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggleFor(m.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-medium transition-all touch:min-h-11 touch:pl-1.5",
                    on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted/60",
                  )}
                >
                  <MemberAvatar name={m.displayName} color={m.color} size="sm" />
                  {m.id === currentMemberId ? "Me" : m.displayName}
                  {left ? <span className="font-normal opacity-70">(left)</span> : null}
                </button>
              );
            })}
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            {needOne ? "At least one person: it was for somebody." : ""}
          </p>
          {/* A note only: household spending is not split, so this never changes anyone's totals. */}
          <p className="text-xs text-muted-foreground">
            {everyone
              ? "For the whole household."
              : `Noted as for ${forWhom.length === 1 ? "1 person" : `these ${forWhom.length}`}. Totals don't change; it counts as household spending.`}
          </p>
        </Field>

        {/* Note */}
        {showNote ? (
          <Field data-invalid={!!form.formState.errors.note}>
            <FieldLabel htmlFor="note">Note</FieldLabel>
            <Textarea id="note" maxLength={TEXT_LIMITS.note} rows={2} placeholder="Anything worth remembering" {...form.register("note")} />
            <FieldError errors={[form.formState.errors.note]} />
          </Field>
        ) : (
          <button
            type="button"
            onClick={() => {
              setShowNote(true);
              // Straight into the note: revealing it is a request to type one.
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
