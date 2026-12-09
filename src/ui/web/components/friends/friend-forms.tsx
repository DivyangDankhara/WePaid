"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { cn } from "cn";
import { CheckIcon, UserPlusIcon, XIcon } from "lucide-react";
import { useToday } from "@/ui/web/lib/use-today";
import { friendRequestInput, groupInput, settlementInput, type FriendRequestInput, type GroupInput, type SettlementInput } from "@wepaid/core/application/validation";
import type { CurrencyAmount } from "@wepaid/core/domain/balances";
import { CURRENCIES, GROUP_EMOJI } from "@wepaid/core/domain/constants";
import { formatDateFull, todayISO } from "@wepaid/core/domain/dates";
import { currencySymbol, formatMoney, toInputValue, toMinor } from "@wepaid/core/domain/money";
import {
  createGroup,
  deleteGroup,
  deleteSettlement,
  recordSettlement,
  removeFriend,
  respondToFriendRequest,
  sendFriendRequest,
  updateGroup,
} from "@/interface/web/actions/friends";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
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
import { ConfirmButton } from "@/ui/web/components/friends/confirm-button";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect } from "@/ui/web/components/ui/native-select";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { runAction } from "@/ui/web/lib/run-action";
import { focusPageHeading } from "@/ui/web/lib/focus-page";

type Person = { userId: string; name: string; color: string; viaHousehold?: boolean };

/** Add a friend by the email they signed up with. */
export function AddFriendForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<FriendRequestInput>({ resolver: zodResolver(friendRequestInput), defaultValues: { email: "" } });

  async function submit(values: FriendRequestInput) {
    setServerError(null);
    const res = await runAction(() => sendFriendRequest(values));
    if (!res.ok) return setServerError(res.error);
    toast.success(res.data.status === "accepted" ? "You are now friends" : "Request sent");
    form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input type="email" placeholder="friend@email.com" aria-label="Friend's email" {...form.register("email")} />
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? <Spinner /> : <UserPlusIcon data-icon="inline-start" />} Add
        </Button>
      </div>
      {form.formState.errors.email ? <p className="text-sm text-destructive">{form.formState.errors.email.message}</p> : null}
      {serverError ? <p className="text-sm text-destructive">{serverError}</p> : null}
      <p className="text-xs text-muted-foreground">They need a WePaid account. Nothing is shared until they accept.</p>
    </form>
  );
}

export function RequestActions({ friendshipId, incoming }: { friendshipId: string; incoming: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // Stays busy until the refreshed list has landed (and this row is gone), so a second tap can't
  // answer the same request again.
  const [refreshing, startRefresh] = useTransition();

  async function respond(accept: boolean) {
    setBusy(true);
    const res = await runAction(() => (incoming ? respondToFriendRequest(friendshipId, accept) : removeFriend(friendshipId)));
    if (!res.ok) {
      setBusy(false);
      return toast.error(res.error);
    }
    toast.success(incoming ? (accept ? "Friend added" : "Request declined") : "Request cancelled");
    startRefresh(() => router.refresh());
  }

  if (!incoming) {
    return (
      <Button variant="ghost" size="sm" disabled={busy || refreshing} onClick={() => respond(false)}>
        Cancel
      </Button>
    );
  }
  return (
    <div className="flex gap-1.5">
      <Button size="sm" disabled={busy || refreshing} onClick={() => respond(true)}>
        {busy || refreshing ? <Spinner /> : <CheckIcon data-icon="inline-start" />} Accept
      </Button>
      <Button variant="ghost" size="sm" disabled={busy || refreshing} onClick={() => respond(false)} aria-label="Decline" title="Decline">
        <XIcon />
      </Button>
    </div>
  );
}

export function RemoveFriendButton({ friendshipId, name }: { friendshipId: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      trigger={{ variant: "outline", size: "sm" }}
      title={`Remove ${name}?`}
      description="Your shared history stays, and you can still settle anything between you, but they leave your friends list."
      confirmLabel="Remove friend"
      cancelLabel="Keep"
      destructive
      onConfirm={async () => {
        const res = await removeFriend(friendshipId);
        if (!res.ok) {
          toast.error(res.error);
          return false;
        }
        toast.success(`${name} removed`);
        router.push("/friends");
        router.refresh();
        return true;
      }}
    >
      Remove friend
    </ConfirmButton>
  );
}

/**
 * Settle up. A settlement pays down one currency only, so the form starts on
 * a currency that actually has something outstanding, with that amount filled
 * in and the direction pre-set from its sign — if they owe you, the default is
 * that they paid you — because picking the wrong way round is the easiest
 * mistake to make here. Switching currency re-fills both for that currency.
 */
export function SettleUpForm({
  other,
  balances,
  currency,
  groupId,
  onDone,
}: {
  other: Person;
  /** Signed per-currency balance with this person (positive: they owe you). */
  balances: CurrencyAmount[];
  /** Fallback currency when nothing is outstanding — the viewer's own, or the group's. */
  currency: string;
  groupId?: string | null;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const balanceIn = (code: string) => balances.find((b) => b.currency === code)?.amountMinor ?? 0;
  const prefill = (code: string) => {
    const minor = balanceIn(code);
    return {
      direction: minor > 0 ? ("theyPaidMe" as const) : ("iPaidThem" as const),
      amount: minor !== 0 ? toInputValue(Math.abs(minor), code) : "",
    };
  };
  const startCurrency = balances[0]?.currency ?? currency;

  const today = useToday();
  const form = useForm<SettlementInput>({
    resolver: zodResolver(settlementInput),
    defaultValues: {
      otherUserId: other.userId,
      ...prefill(startCurrency),
      currency: startCurrency,
      date: todayISO(),
      note: "",
      groupId: groupId ?? null,
    },
  });
  const selected = useWatch({ control: form.control, name: "currency" }) ?? startCurrency;
  const direction = useWatch({ control: form.control, name: "direction" });
  const amountMinor = toMinor(useWatch({ control: form.control, name: "amount" }) ?? "", selected);
  const outstanding = balanceIn(selected);
  /** Every currency you can pick, with the ones that have a balance first. */
  const currencies = [...new Set([...balances.map((b) => b.currency), currency, ...CURRENCIES.map((c) => c.code)])];

  /**
   * Paying more than is owed (or paying the way nothing is owed) is allowed —
   * lending someone money is a real thing — but it flips the balance, so say so
   * before it happens rather than after.
   */
  const theyPay = direction === "theyPaidMe";
  const owedThatWay = theyPay ? Math.max(outstanding, 0) : Math.max(-outstanding, 0);
  const excess = amountMinor ? amountMinor - owedThatWay : 0;
  const money = (minor: number) => formatMoney(minor, selected);
  const overpaid =
    excess <= 0
      ? null
      : owedThatWay === 0
        ? theyPay
          ? `${other.name} doesn't owe you anything in ${selected} — recording this means you owe them ${money(excess)}.`
          : `You don't owe ${other.name} anything in ${selected} — recording this means they owe you ${money(excess)}.`
        : theyPay
          ? `That is ${money(excess)} more than the ${money(owedThatWay)} ${other.name} owes — you would then owe them ${money(excess)}.`
          : `That is ${money(excess)} more than the ${money(owedThatWay)} you owe — ${other.name} would then owe you ${money(excess)}.`;

  /** Validated values waiting for the confirmation dialog. */
  const [confirming, setConfirming] = useState<SettlementInput | null>(null);
  const [saving, startSaving] = useTransition();

  function record(values: SettlementInput) {
    startSaving(async () => {
      setServerError(null);
      const res = await runAction(() => recordSettlement(values));
      setConfirming(null);
      if (!res.ok) return setServerError(res.error);
      const { id } = res.data;
      // Say what was recorded (it may be a part payment), and leave time to reach Undo.
      const recorded = formatMoney(toMinor(values.amount, values.currency) ?? 0, values.currency);
      toast.success(`${recorded} recorded`, {
        duration: 10_000,
        action: {
          label: "Undo",
          onClick: async () => {
            const undone = await deleteSettlement(id);
            if (!undone.ok) return toast.error(undone.error);
            toast.success("Settlement removed");
            router.refresh();
            focusPageHeading();
          },
        },
      });
      onDone?.();
      router.refresh();
      focusPageHeading();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(setConfirming)} className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="direction">Which way?</FieldLabel>
        <NativeSelect id="direction" className="w-full" {...form.register("direction")}>
          <option value="theyPaidMe">{other.name} paid me</option>
          <option value="iPaidThem">I paid {other.name}</option>
        </NativeSelect>
      </Field>
      <FieldGroup className="sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="settle-amount">Amount</FieldLabel>
          <div className="flex items-center gap-1.5">
            <NativeSelect
              aria-label="Currency"
              className="shrink-0"
              {...form.register("currency", {
                onChange: (e: ChangeEvent<HTMLSelectElement>) => {
                  const next = prefill(e.target.value);
                  form.setValue("direction", next.direction);
                  form.setValue("amount", next.amount);
                },
              })}
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {currencySymbol(code) === code ? code : `${currencySymbol(code)} ${code}`}
                </option>
              ))}
            </NativeSelect>
            <Input id="settle-amount" inputMode="decimal" {...form.register("amount")} />
          </div>
          {form.formState.errors.amount ? <FieldError>{form.formState.errors.amount.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="settle-date">When</FieldLabel>
          <Input id="settle-date" type="date" max={today} aria-invalid={!!form.formState.errors.date} {...form.register("date")} />
          {form.formState.errors.date ? <FieldError>{form.formState.errors.date.message}</FieldError> : null}
        </Field>
      </FieldGroup>
      {overpaid ? (
        <p role="status" className="rounded-lg border border-brand/40 bg-brand-soft px-3 py-2 text-sm">
          {overpaid}
        </p>
      ) : null}
      {serverError ? <p className="text-sm text-destructive">{serverError}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? <Spinner /> : null} Record payment
        </Button>
        <span className="text-sm text-muted-foreground">
          {outstanding > 0
            ? `${other.name} owes ${formatMoney(outstanding, selected)}`
            : outstanding < 0
              ? `You owe ${formatMoney(-outstanding, selected)}`
              : `Nothing outstanding in ${selected}`}
        </span>
      </div>

      <AlertDialog open={confirming !== null} onOpenChange={(open) => (open || saving ? undefined : setConfirming(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Record this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirming
                ? `${confirming.direction === "theyPaidMe" ? `${other.name} paid you` : `You paid ${other.name}`} ${formatMoney(
                    toMinor(confirming.amount, confirming.currency) ?? 0,
                    confirming.currency,
                  )} on ${formatDateFull(confirming.date)}. It shows up for both of you.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {overpaid ? <p className="text-sm font-medium">{overpaid}</p> : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Go back</AlertDialogCancel>
            <AlertDialogAction disabled={saving} onClick={() => confirming && record(confirming)}>
              {saving ? <Spinner /> : null} Record payment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

/** Settle up inside a group: pick who with, then the same form as on a person's page. */
export function GroupSettleUp({
  members,
  currency,
  groupId,
}: {
  /** Members you have a balance with in this group. */
  members: (Person & { balances: CurrencyAmount[] })[];
  currency: string;
  groupId: string;
}) {
  const [userId, setUserId] = useState(members[0]?.userId);
  const other = members.find((m) => m.userId === userId) ?? members[0];
  if (!other) return null;
  return (
    <div className="flex flex-col gap-4">
      {members.length > 1 ? (
        <Field>
          <FieldLabel htmlFor="settle-with">With</FieldLabel>
          <NativeSelect id="settle-with" className="w-full" value={other.userId} onChange={(e) => setUserId(e.target.value)}>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : null}
      <SettleUpForm
        key={`${other.userId}:${other.balances.map((b) => `${b.currency}${b.amountMinor}`).join()}`}
        other={other}
        balances={other.balances}
        currency={currency}
        groupId={groupId}
      />
    </div>
  );
}

/** Create or edit a group: a name, an emoji, and who is in it. */
export function GroupForm({
  people,
  currency,
  group,
  onDone,
}: {
  people: Person[];
  currency: string;
  group?: { id: string; name: string; emoji: string; currency: string; memberIds: string[] };
  onDone?: () => void;
}) {
  const router = useRouter();
  const isEdit = !!group;
  const [serverError, setServerError] = useState<string | null>(null);
  const [memberIds, setMemberIds] = useState<string[]>(group?.memberIds ?? []);
  const [emoji, setEmoji] = useState(group?.emoji ?? GROUP_EMOJI[0]);

  const form = useForm<GroupInput>({
    resolver: zodResolver(groupInput),
    defaultValues: {
      name: group?.name ?? "",
      emoji: group?.emoji ?? GROUP_EMOJI[0],
      currency: group?.currency ?? currency,
      memberIds: group?.memberIds ?? [],
    },
  });

  /** Set once a save succeeded and the page is moving on: keeps the button busy until it has gone. */
  const [leaving, setLeaving] = useState(false);

  async function submit(values: GroupInput) {
    setServerError(null);
    const payload = { ...values, emoji, memberIds };
    if (group) {
      const res = await runAction(() => updateGroup(group.id, payload));
      if (!res.ok) return setServerError(res.error);
      toast.success("Group updated");
      onDone?.();
    } else {
      const res = await runAction(() => createGroup(payload));
      if (!res.ok) return setServerError(res.error);
      toast.success("Group created");
      setLeaving(true);
      onDone?.();
      router.push(`/friends/groups/${res.data.id}`);
    }
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="group-name">Name</FieldLabel>
        <Input id="group-name" placeholder="Goa trip, Friday crew…" {...form.register("name")} />
        {form.formState.errors.name ? <FieldError>{form.formState.errors.name.message}</FieldError> : null}
      </Field>

      <Field>
        <FieldLabel htmlFor="group-currency">Currency</FieldLabel>
        <NativeSelect id="group-currency" className="w-full" {...form.register("currency")}>
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">New expenses in this group start in this currency. Each expense keeps its own.</p>
      </Field>

      <Field>
        <FieldLabel>Icon</FieldLabel>
        <div className="flex flex-wrap gap-1.5">
          {GROUP_EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              aria-pressed={emoji === e}
              aria-label={`Icon ${e}`}
              className={cn(
                "inline-flex size-10 items-center justify-center rounded-lg border text-xl transition-colors",
                emoji === e ? "border-foreground bg-muted" : "hover:bg-muted",
              )}
            >
              {e}
            </button>
          ))}
        </div>
      </Field>

      <Field>
        <FieldLabel>Who&apos;s in it?</FieldLabel>
        {people.length === 0 ? (
          <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Add a friend first.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {people.map((p) => {
              const on = memberIds.includes(p.userId);
              return (
                <button
                  key={p.userId}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setMemberIds((prev) => (on ? prev.filter((id) => id !== p.userId) : [...prev, p.userId]))}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm font-medium transition-colors",
                    on ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted",
                  )}
                >
                  <MemberAvatar name={p.name} color={p.color} size="xs" />
                  {p.name}
                  {on ? <CheckIcon className="size-3.5" /> : null}
                </button>
              );
            })}
          </div>
        )}
        <p className="text-xs text-muted-foreground">You are always in your own group.</p>
      </Field>

      {serverError ? <p className="text-sm text-destructive">{serverError}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={form.formState.isSubmitting || leaving}>
          {form.formState.isSubmitting || leaving ? <Spinner /> : null} {isEdit ? "Save group" : "Create group"}
        </Button>
        {isEdit ? <DeleteGroupButton id={group.id} name={group.name} /> : null}
      </div>
    </form>
  );
}

function DeleteGroupButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      trigger={{ variant: "ghost" }}
      title={`Delete ${name}?`}
      description="Only an empty group can be deleted — one with expenses or settlements keeps its history."
      confirmLabel="Delete group"
      cancelLabel="Keep it"
      destructive
      onConfirm={async () => {
        const res = await deleteGroup(id);
        if (!res.ok) {
          toast.error(res.error);
          return false;
        }
        toast.success("Group deleted");
        router.push("/friends");
        router.refresh();
        return true;
      }}
    >
      Delete
    </ConfirmButton>
  );
}
