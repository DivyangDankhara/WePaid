"use client";

import { handleRadioGroupKeyDown, radioTabIndex } from "@/ui/web/components/app/radio-group-keys";
import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { cn } from "cn";
import { CheckIcon, UsersIcon } from "lucide-react";
import { useToday } from "@/ui/web/lib/use-today";
import { amountProblemMessage as amountMessage, sharedExpenseInput, type SharedExpenseInput, TEXT_LIMITS } from "@wepaid/core/application/validation";
import { CURRENCIES, EARLIEST_ENTRY_DATE } from "@wepaid/core/domain/constants";
import { todayISO } from "@wepaid/core/domain/dates";
import { currencySymbol, formatMoney, parseMinor, toInputValue, toMinor } from "@wepaid/core/domain/money";
import { remainderOrder, splitEquallyBy } from "@wepaid/core/domain/split";
import { createSharedExpense, updateSharedExpense } from "@/interface/web/actions/friends";
import { FormActions } from "@/ui/web/components/app/form-actions";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { amountTextSize } from "@/ui/web/components/app/amount-field-extras";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect } from "@/ui/web/components/ui/native-select";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { Textarea } from "@/ui/web/components/ui/textarea";
import { runAction } from "@/ui/web/lib/run-action";

export type FormPerson = { userId: string; name: string; color: string; viaHousehold?: boolean };
export type FormGroup = { id: string; name: string; emoji: string; currency: string; members: FormPerson[] };

export type ExistingSharedExpense = {
  id: string;
  groupId: string | null;
  paidByUserId: string;
  amountMinor: number;
  currency: string;
  date: string;
  label: string | null;
  note: string | null;
  splitMode: "equal" | "exact";
  shares: { userId: string; shareMinor: number }[];
};

type Props = {
  /**
   * You, plus everyone you can pick. When editing, include the people already
   * on the expense even if they are not your friends — anyone missing from
   * this list could not be shown, and would be dropped on save.
   */
  me: FormPerson;
  people: FormPerson[];
  groups: FormGroup[];
  /** The viewer's own currency. A new expense in a group starts in the group's currency instead. */
  defaultCurrency: string;
  expense?: ExistingSharedExpense;
  defaultGroupId?: string;
  defaultWithUserId?: string;
  redirectTo?: string;
  onDone?: () => void;
};

export function SharedExpenseForm({
  me,
  people,
  groups,
  defaultCurrency,
  expense,
  defaultGroupId,
  defaultWithUserId,
  redirectTo,
  onDone,
}: Props) {
  const router = useRouter();
  const isEdit = !!expense;
  const [showNote, setShowNote] = useState(!!expense?.note);
  const [serverError, setServerError] = useState<string | null>(null);

  const everyone = useMemo(() => [me, ...people], [me, people]);
  const byId = useMemo(() => new Map(everyone.map((p) => [p.userId, p])), [everyone]);

  /**
   * Who starts ticked: the people already on the expense (and whoever paid), or
   * a sensible default. Everyone already on an expense stays on it unless you
   * untick them yourself — even people you are not friends with — so saving a
   * typo fix can never quietly drop someone or change who paid.
   */
  const existingIds = useMemo(
    () => (expense ? [...new Set([...expense.shares.map((s) => s.userId), expense.paidByUserId])] : []),
    [expense],
  );
  const initialIds = expense
    ? existingIds
    : defaultGroupId
      ? (groups.find((g) => g.id === defaultGroupId)?.members.map((m) => m.userId) ?? [me.userId])
      : defaultWithUserId
        ? [me.userId, defaultWithUserId]
        : [me.userId];

  const [selected, setSelected] = useState<string[]>(initialIds);
  /** Set once you pick a currency yourself — after that, switching group leaves it alone. */
  const [currencyPicked, setCurrencyPicked] = useState(false);
  const startCurrency = expense?.currency ?? groups.find((g) => g.id === defaultGroupId)?.currency ?? defaultCurrency;
  const [exact, setExact] = useState<Record<string, string>>(() =>
    Object.fromEntries((expense?.shares ?? []).map((s) => [s.userId, toInputValue(s.shareMinor, startCurrency)])),
  );

  /**
   * No zod resolver: the participant list lives in `selectedIds` (derived from
   * the ticked people and the chosen group), so validating a copy of it held in
   * form state would check something that is always one render behind. The whole
   * payload is assembled and parsed once, on submit, against the same schema the
   * server uses.
   */
  const today = useToday();
  const form = useForm<SharedExpenseInput>({
    defaultValues: {
      groupId: expense?.groupId ?? defaultGroupId ?? "",
      paidByUserId: expense?.paidByUserId ?? me.userId,
      amount: expense ? toInputValue(expense.amountMinor, expense.currency) : "",
      currency: startCurrency,
      date: expense?.date ?? "",
      label: expense?.label ?? "",
      note: expense?.note ?? "",
      splitMode: expense?.splitMode ?? "equal",
      participants: initialIds.map((userId) => ({ userId })),
    },
  });

  useEffect(() => {
    if (!form.getValues("date")) form.setValue("date", todayISO());
  }, [form]);

  const amount = useWatch({ control: form.control, name: "amount" });
  const splitMode = useWatch({ control: form.control, name: "splitMode" });
  const groupId = useWatch({ control: form.control, name: "groupId" });
  const paidByUserId = useWatch({ control: form.control, name: "paidByUserId" });
  const currency = useWatch({ control: form.control, name: "currency" }) ?? startCurrency;

  const totalMinor = toMinor(amount ?? "", currency) ?? 0;
  const group = groups.find((g) => g.id === groupId);
  /**
   * Picking a group narrows the candidates to that group's members. An expense
   * already in that group also keeps the people on it who have since left.
   */
  const candidates = group
    ? everyone.filter(
        (p) => group.members.some((m) => m.userId === p.userId) || (expense?.groupId === group.id && existingIds.includes(p.userId)),
      )
    : everyone;

  /**
   * Derived rather than synced: switching group filters the ticked people down
   * to that group without rewriting state, so a switch back restores the
   * earlier picks and no effect has to chase the selection.
   */
  const selectedIds = useMemo(() => {
    const allowed = new Set(candidates.map((p) => p.userId));
    const kept = selected.filter((id) => allowed.has(id));
    return kept.includes(me.userId) ? kept : [me.userId, ...kept];
  }, [candidates, selected, me.userId]);

  /** The payer has to be on the expense; fall back to you rather than a stale id. */
  const payerId = selectedIds.includes(paidByUserId) ? paidByUserId : me.userId;

  // The same order the server uses, so the preview is what gets stored.
  const equalShares = splitEquallyBy(totalMinor, remainderOrder(selectedIds, payerId));
  const exactMinor = Object.fromEntries(selectedIds.map((id) => [id, toMinor(exact[id] ?? "", currency) ?? 0]));
  const assigned = selectedIds.reduce((sum, id) => sum + (splitMode === "equal" ? equalShares[id] : exactMinor[id]), 0);
  const unassigned = totalMinor - assigned;

  function toggle(userId: string) {
    if (userId === me.userId) return; // you are always on your own expense
    setSelected((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  }

  /** Hand the remaining amount to whoever has not been given one yet. */
  function fillRemaining(userId: string) {
    setExact((prev) => ({ ...prev, [userId]: toInputValue(Math.max(0, unassigned + (exactMinor[userId] ?? 0)), currency) }));
  }

  /** Set once a save succeeded and the page is moving on: keeps the button busy until it has gone. */
  const [leaving, setLeaving] = useState(false);

  /** Back where the expense belongs: its group, else the one other person on it, else Friends. */
  function homeFor(groupIdValue: string | null | undefined, ids: string[]) {
    if (redirectTo) return redirectTo;
    if (groupIdValue) return `/friends/groups/${groupIdValue}`;
    const others = ids.filter((id) => id !== me.userId);
    return others.length === 1 ? `/friends/${others[0]}` : "/friends";
  }

  async function submit(values: SharedExpenseInput) {
    setServerError(null);
    // Say what is missing instead of greying the button out with no reason.
    let blocked = false;
    const parsedAmount = parseMinor(values.amount ?? "", currency);
    if (!parsedAmount.ok || parsedAmount.minor === 0) {
      form.setError("amount", { message: amountMessage(parsedAmount.ok ? "zero" : parsedAmount.problem, currency) });
      blocked = true;
    }
    if (selectedIds.length < 2) {
      form.setError("participants", { message: "Pick at least one other person" });
      blocked = true;
    } else if (splitMode === "exact" && unassigned !== 0) {
      form.setError("participants", { message: unassigned > 0 ? "The shares don't add up to the total yet" : "The shares add up to more than the total" });
      blocked = true;
    }
    if (blocked) return;
    const payload: SharedExpenseInput = {
      ...values,
      groupId: values.groupId || null,
      paidByUserId: payerId,
      participants: selectedIds.map((userId) => ({ userId, amount: splitMode === "exact" ? (exact[userId] ?? "") : undefined })),
    };

    const parsed = sharedExpenseInput.safeParse(payload);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string") form.setError(field as keyof SharedExpenseInput, { message: issue.message });
      }
      return;
    }

    const res = isEdit ? await runAction(() => updateSharedExpense(expense.id, payload)) : await runAction(() => createSharedExpense(payload));
    if (!res.ok) {
      setServerError(res.error);
      for (const [field, messages] of Object.entries(res.fieldErrors ?? {})) {
        if (messages?.[0]) form.setError(field as keyof SharedExpenseInput, { message: messages[0] });
      }
      return;
    }
    toast.success(isEdit ? "Expense updated" : "Expense added");
    setLeaving(true);
    onDone?.();
    // Replace, so Back from where you land doesn't reopen the saved form.
    router.replace(homeFor(payload.groupId, selectedIds));
    router.refresh();
  }

  const symbol = currencySymbol(currency);
  const currencies = [...new Set([currency, defaultCurrency, ...CURRENCIES.map((c) => c.code)])];

  return (
    <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-6">
      {/* Amount */}
      <div>
        <div className="flex items-baseline gap-1.5 border-b-2 border-input pb-2 transition-colors focus-within:border-foreground">
          <span className="text-2xl font-medium text-muted-foreground">{symbol}</span>
          <input
            {...form.register("amount")}
            inputMode="decimal"
            // Opening an expense to look at it must not pop the keyboard; only a new one starts typing.
            autoFocus={!isEdit}
            placeholder="0"
            aria-label="Amount"
            className={cn("tnum w-full min-w-0 bg-transparent font-semibold tracking-tight placeholder:text-muted-foreground", amountTextSize(amount, "4xl"))}
          />
          <NativeSelect aria-label="Currency" size="sm" className="shrink-0 self-center" {...form.register("currency", { onChange: () => setCurrencyPicked(true) })}>
            {currencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </NativeSelect>
        </div>
        {form.formState.errors.amount ? <p className="mt-1.5 text-sm text-destructive">{form.formState.errors.amount.message}</p> : null}
      </div>

      {/* Who's on it */}
      <Field>
        <FieldLabel id="whos-on-this">
          Who&apos;s on this? <span className="font-normal text-muted-foreground">({selectedIds.length})</span>
        </FieldLabel>
        {candidates.length <= 1 ? (
          <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
            {group ? (
              <>
                Nobody else is in {group.name} yet.{" "}
                <Link href={`/friends/groups/${group.id}`} className="font-medium text-foreground underline underline-offset-4">
                  Add people to the group
                </Link>
                , or pick &ldquo;No group&rdquo; below.
              </>
            ) : (
              <>
                Add a friend first: they see only what you share with them.{" "}
                <Link href="/friends" className="font-medium text-foreground underline underline-offset-4">
                  Add a friend
                </Link>
              </>
            )}
          </p>
        ) : (
          <div role="group" aria-labelledby="whos-on-this" className="flex flex-wrap gap-1.5">
            {candidates.map((p) => {
              const on = selectedIds.includes(p.userId);
              const isMe = p.userId === me.userId;
              return (
                <button
                  key={p.userId}
                  type="button"
                  onClick={() => toggle(p.userId)}
                  aria-pressed={on}
                  disabled={isMe}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm font-medium transition-colors touch:min-h-11 touch:pl-1.5",
                    on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted",
                    isMe && "cursor-default",
                  )}
                >
                  <MemberAvatar name={p.name} color={p.color} size="xs" />
                  {isMe ? "You" : p.name}
                  {on ? <CheckIcon className="size-3.5" /> : null}
                </button>
              );
            })}
          </div>
        )}
        {form.formState.errors.participants ? <FieldError>{form.formState.errors.participants.message}</FieldError> : null}
      </Field>

      {/* Who paid */}
      <Field>
        <FieldLabel htmlFor="paidByUserId">Who paid?</FieldLabel>
        <NativeSelect id="paidByUserId" {...form.register("paidByUserId")} value={payerId}>
          {selectedIds.map((id) => (
            <option key={id} value={id}>
              {id === me.userId ? "You" : (byId.get(id)?.name ?? "Someone")}
            </option>
          ))}
        </NativeSelect>
      </Field>

      {/* Split */}
      <Field>
        <div className="flex items-center justify-between gap-3">
          <FieldLabel>How to split</FieldLabel>
          <Controller
            control={form.control}
            name="splitMode"
            render={({ field }) => {
              const pick = (mode: "equal" | "exact") => {
                field.onChange(mode);
                // Seed the boxes with the even split so nobody starts from zero.
                if (mode === "exact") {
                  setExact(Object.fromEntries(selectedIds.map((id) => [id, toInputValue(equalShares[id] ?? 0, currency)])));
                }
              };
              const modes = ["equal", "exact"] as const;
              return (
                // A choice of two, not tabs: one Tab stop, arrows move and select.
                <div
                  className="inline-flex rounded-lg bg-muted p-0.5"
                  role="radiogroup"
                  aria-label="How to split"
                  onKeyDown={(e) => handleRadioGroupKeyDown(e, modes, field.value, pick)}
                >
                  {modes.map((mode, index) => (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={field.value === mode}
                      tabIndex={radioTabIndex(field.value === mode, index, true)}
                      onClick={() => pick(mode)}
                      className={cn(
                        "rounded-md px-3 py-1 text-sm font-medium transition-colors touch:min-h-11",
                        field.value === mode ? "bg-background text-foreground shadow-sm ring-1 ring-input" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {mode === "equal" ? "Equally" : "Exact amounts"}
                    </button>
                  ))}
                </div>
              );
            }}
          />
        </div>

        <ul className="mt-1 flex flex-col divide-y rounded-lg border">
          {selectedIds.map((id) => {
            const p = byId.get(id);
            const isPayer = id === payerId;
            return (
              <li key={id} className="flex items-center gap-2.5 px-3 py-2">
                <MemberAvatar name={p?.name ?? "?"} color={p?.color ?? "#8a8a8a"} size="xs" />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {id === me.userId ? "You" : p?.name}
                  {isPayer ? <span className="ml-1.5 text-xs text-muted-foreground">{" "}paid</span> : null}
                </span>
                {splitMode === "equal" ? (
                  <span className="tnum text-sm font-medium">{formatMoney(equalShares[id] ?? 0, currency)}</span>
                ) : (
                  <span className="flex items-center gap-1">
                    <span className="text-xs text-muted-foreground">{symbol}</span>
                    {/* The input primitive: its border, focus ring and 44px touch height. */}
                    <Input
                      value={exact[id] ?? ""}
                      onChange={(e) => setExact((prev) => ({ ...prev, [id]: e.target.value }))}
                      onFocus={(e) => e.currentTarget.select()}
                      inputMode="decimal"
                      aria-label={`Share for ${id === me.userId ? "you" : p?.name}`}
                      className="tnum w-24 text-right"
                    />
                    {unassigned !== 0 ? (
                      <button
                        type="button"
                        onClick={() => fillRemaining(id)}
                        className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline touch:-my-3 touch:min-h-11 touch:px-2"
                      >
                        rest
                      </button>
                    ) : null}
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        {splitMode === "exact" && totalMinor > 0 ? (
          <p className={cn("text-sm", unassigned === 0 ? "text-positive" : "text-destructive")}>
            {unassigned === 0
              ? "Shares add up."
              : unassigned > 0
                ? `${formatMoney(unassigned, currency)} still to assign`
                : `${formatMoney(-unassigned, currency)} over the total`}
          </p>
        ) : null}
      </Field>

      <FieldGroup className="sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="label">What for?</FieldLabel>
          <Input id="label" maxLength={TEXT_LIMITS.label} placeholder="Dinner, cab, tickets…" aria-invalid={!!form.formState.errors.label} {...form.register("label")} />
          {form.formState.errors.label ? <FieldError>{form.formState.errors.label.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="date">When</FieldLabel>
          <Input id="date" type="date" min={EARLIEST_ENTRY_DATE} max={today} {...form.register("date")} />
          {form.formState.errors.date ? <FieldError>{form.formState.errors.date.message}</FieldError> : null}
        </Field>
      </FieldGroup>

      {groups.length > 0 ? (
        <Field>
          <FieldLabel htmlFor="groupId">Group</FieldLabel>
          <NativeSelect
            id="groupId"
            className="w-full"
            {...form.register("groupId", {
              onChange: (e: ChangeEvent<HTMLSelectElement>) => {
                // A new expense follows the group's currency until you pick one yourself.
                const picked = groups.find((g) => g.id === e.target.value);
                if (!isEdit && picked && !currencyPicked) form.setValue("currency", picked.currency);
              },
            })}
          >
            <option value="">No group — just these people</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : null}

      {showNote ? (
        <Field>
          <FieldLabel htmlFor="note">Note</FieldLabel>
          <Textarea id="note" maxLength={TEXT_LIMITS.note} rows={2} aria-invalid={!!form.formState.errors.note} {...form.register("note")} />
          {form.formState.errors.note ? <FieldError>{form.formState.errors.note.message}</FieldError> : null}
        </Field>
      ) : (
        <button type="button" onClick={() => {
              setShowNote(true);
              requestAnimationFrame(() => form.setFocus("note"));
            }} className="self-start text-sm text-muted-foreground hover:text-foreground touch:-my-3 touch:inline-flex touch:min-h-11 touch:items-center">
          + Add a note
        </button>
      )}

      {serverError ? <p className="text-sm text-destructive">{serverError}</p> : null}

      <FormActions inSheet={!!onDone}>
        <Button type="submit" size="lg" className="h-11 lg:h-9" disabled={form.formState.isSubmitting || leaving}>
          {form.formState.isSubmitting || leaving ? <Spinner /> : null}
          {isEdit ? "Save changes" : "Add shared expense"}
        </Button>
        {/* A link, not history.back(): opened directly, "back" would leave the app. */}
        <Button
          variant="ghost"
          size="lg"
          className="h-11 lg:h-9"
          render={<Link href={homeFor(expense?.groupId ?? defaultGroupId, expense ? existingIds : defaultWithUserId ? [me.userId, defaultWithUserId] : [])} />}
        >
          Cancel
        </Button>
      </FormActions>

      {selectedIds.length >= 2 && totalMinor > 0 ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <UsersIcon className="size-3.5" />
          {payerId === me.userId
            ? `You paid ${formatMoney(totalMinor, currency)} — ${formatMoney(totalMinor - (splitMode === "equal" ? (equalShares[me.userId] ?? 0) : (exactMinor[me.userId] ?? 0)), currency)} comes back to you.`
            : `${byId.get(payerId)?.name ?? "They"} paid — you owe ${formatMoney(splitMode === "equal" ? (equalShares[me.userId] ?? 0) : (exactMinor[me.userId] ?? 0), currency)}.`}
        </p>
      ) : null}
    </form>
  );
}
