"use client";

import { ACTION_FAILED, runAction } from "@/ui/web/lib/run-action";
import { handleRadioGroupKeyDown, radioTabIndex } from "@/ui/web/components/app/radio-group-keys";
import { registerWithDefault } from "@/ui/web/lib/register-with-default";
import { useState, useSyncExternalStore, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarIcon, CheckIcon, CopyIcon, CrownIcon, LinkIcon, RefreshCwIcon, Share2Icon, UserMinusIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  regenerateInviteCode,
  removeMember,
  setMemberSince,
  transferOwnership,
  updateHousehold,
  updateProfile,
} from "@/interface/web/actions/household";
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
  AlertDialogTrigger,
} from "@/ui/web/components/ui/alert-dialog";
import { Badge } from "@/ui/web/components/ui/badge";
import { Button } from "@/ui/web/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/ui/web/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { useToday } from "@/ui/web/lib/use-today";
import { CURRENCIES, MEMBER_COLORS, TIME_ZONES, EARLIEST_ENTRY_DATE } from "@wepaid/core/domain/constants";
import { formatDateFull, todayISO } from "@wepaid/core/domain/dates";
import {
  householdInput,
  memberSinceInput,
  profileInput,
  type HouseholdInput,
  type MemberSinceInput,
  type ProfileInput, TEXT_LIMITS } from "@wepaid/core/application/validation";

// --- Household -----------------------------------------------------------------

const noSubscription = () => () => {};
const noZones: string[] = [];
let zoneCache: string[] | null = null;
/** The browser's IANA zones ("Region/City" only), read once. */
const browserZones = () =>
  (zoneCache ??= typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone").filter((z) => z.includes("/")) : noZones);

export function HouseholdForm({
  name,
  currency,
  timeZone,
  canEdit,
  allowedCurrencies,
}: {
  name: string;
  currency: string;
  /** IANA zone that decides the household's "today" and month boundaries. */
  timeZone: string;
  canEdit: boolean;
  /** Currencies the owner may switch to now (same decimals once amounts exist). */
  allowedCurrencies: string[];
}) {
  const form = useForm<HouseholdInput>({ resolver: zodResolver(householdInput), defaultValues: { name, currency, timeZone } });
  const zones = TIME_ZONES.some((z) => z.id === timeZone) ? TIME_ZONES : [{ id: timeZone, label: timeZone }, ...TIME_ZONES];
  // Every zone the browser knows, after the suggested ones (the list only had 12). Read after
  // hydration: the server's list can differ from the browser's, which would mismatch the options.
  const allZones = useSyncExternalStore(noSubscription, browserZones, () => noZones).filter((z) => !zones.some((s) => s.id === z));
  const [confirming, setConfirming] = useState<HouseholdInput | null>(null);
  const saved = form.formState.defaultValues?.currency ?? currency;
  const savedZone = form.formState.defaultValues?.timeZone ?? timeZone;
  const locked = allowedCurrencies.length < CURRENCIES.length;

  const save = async (values: HouseholdInput) => {
    const res = await runAction(() => updateHousehold(values));
    if (!res.ok) toast.error(res.error, { id: res.error });
    else {
      toast.success("Household updated");
      form.reset(values);
    }
  };
  // A currency change relabels every amount, and a time zone change moves "today" and the month
  // boundaries for everyone: ask first.
  const onSubmit = form.handleSubmit(async (values) => {
    if (values.currency !== saved || (values.timeZone && values.timeZone !== savedZone)) setConfirming(values);
    else await save(values);
  });
  const currencyChange = confirming !== null && confirming.currency !== saved;
  const zoneChange = confirming !== null && !!confirming.timeZone && confirming.timeZone !== savedZone;
  const label = (code: string) => CURRENCIES.find((c) => c.code === code)?.label ?? code;

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <Field data-invalid={!!form.formState.errors.name}>
          <FieldLabel htmlFor="hh-name">Name</FieldLabel>
          <Input id="hh-name" maxLength={TEXT_LIMITS.name} disabled={!canEdit} {...registerWithDefault(form, "name")} />
          <FieldError errors={[form.formState.errors.name]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="hh-currency">Currency</FieldLabel>
          <NativeSelect id="hh-currency" className="w-full" disabled={!canEdit} {...registerWithDefault(form, "currency")}>
            {CURRENCIES.map((c) => {
              const allowed = c.code === saved || allowedCurrencies.includes(c.code);
              return (
                <NativeSelectOption key={c.code} value={c.code} disabled={!allowed}>
                  {c.label}
                  {allowed ? "" : " — different decimals"}
                </NativeSelectOption>
              );
            })}
          </NativeSelect>
          <FieldDescription>
            {!canEdit
              ? "Only the owner can change these."
              : locked
                ? "Amounts are relabelled, not converted — ₹1,500 would read $1,500. Currencies with a different number of decimals are locked because amounts are already recorded."
                : "Amounts are relabelled, not converted. Once anything is recorded, only currencies with the same number of decimals can be chosen."}
          </FieldDescription>
        </Field>
        <Field data-invalid={!!form.formState.errors.timeZone}>
          <FieldLabel htmlFor="hh-time-zone">Time zone</FieldLabel>
          <NativeSelect id="hh-time-zone" className="w-full" disabled={!canEdit} {...registerWithDefault(form, "timeZone")}>
            <optgroup label="Suggested">
              {zones.map((z) => (
                <NativeSelectOption key={z.id} value={z.id}>
                  {z.label}
                </NativeSelectOption>
              ))}
            </optgroup>
            {allZones.length ? (
              <optgroup label="All time zones">
                {allZones.map((z) => (
                  <NativeSelectOption key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </NativeSelectOption>
                ))}
              </optgroup>
            ) : null}
          </NativeSelect>
          <FieldDescription>Decides when &ldquo;today&rdquo; and each month start for the household.</FieldDescription>
          <FieldError errors={[form.formState.errors.timeZone]} />
        </Field>
        {canEdit ? (
          <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty} className="self-start">
            {form.formState.isSubmitting ? <Spinner /> : null}
            Save
          </Button>
        ) : null}
      </FieldGroup>
      <AlertDialog open={confirming !== null} onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {currencyChange ? `Relabel every amount as ${label(confirming!.currency)}?` : "Change the household's time zone?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {currencyChange
                ? "Amounts are relabelled, not converted: every expense and purchase price keeps its number and only the currency changes. Use this to fix a wrong currency, not to convert money. "
                : ""}
              {zoneChange
                ? `“Today” becomes ${formatDateFull(todayISO(new Date(), confirming!.timeZone!))} for everyone, and an expense recorded close to midnight may fall in a different month.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const values = confirming;
                setConfirming(null);
                if (values) await save(values);
              }}
            >
              {currencyChange ? "Relabel amounts" : "Change time zone"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

// --- Invite code -----------------------------------------------------------------

/** Copy the code, or hand it to the phone's share sheet with a line of instructions. */
export function ShareInvite({
  code,
  householdName,
  size = "default",
}: {
  code: string;
  householdName: string;
  size?: "default" | "lg";
}) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  // False on the server and in browsers without a share sheet; no hydration mismatch.
  const canShare = useSyncExternalStore(
    noSubscription,
    () => typeof navigator.share === "function",
    () => false,
  );

  // The invite link opens sign-up on the Join path with the code filled in (and, for someone already
  // signed in, onboarding's Join tab), so nobody has to find the right door and retype the code.
  const link = () => `${window.location.origin}/signup?code=${encodeURIComponent(code)}`;
  const message = () => `Join ${householdName} on WePaid: ${link()} (invite code ${code})`;

  const copy = async (what: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(what === "code" ? code : link());
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error(`Could not copy — select the ${what} and copy it manually`);
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: `Join ${householdName}`, text: message(), url: link() });
    } catch (err) {
      // Dismissing the share sheet is not an error.
      if ((err as Error).name !== "AbortError") await copy("link");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <code
        className={cn(
          "tnum rounded-lg bg-muted px-4 py-2 font-semibold tracking-[0.25em] select-all",
          size === "lg" ? "text-3xl" : "text-2xl",
        )}
        aria-label={`Invite code ${code.split("").join(" ")}`}
      >
        {code}
      </code>
      <Button variant="outline" onClick={() => copy("link")}>
        {copied === "link" ? <CheckIcon data-icon="inline-start" /> : <LinkIcon data-icon="inline-start" />}
        {copied === "link" ? "Copied" : "Copy link"}
      </Button>
      {/* The code alone, for reading out or typing on another device. */}
      <Button variant="outline" onClick={() => copy("code")}>
        {copied === "code" ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
        {copied === "code" ? "Copied" : "Copy code"}
      </Button>
      {canShare ? (
        <Button variant="outline" onClick={share}>
          <Share2Icon data-icon="inline-start" /> Share
        </Button>
      ) : null}
    </div>
  );
}

export function InviteCode({
  code: initial,
  householdName,
  canRegenerate,
}: {
  code: string;
  householdName: string;
  canRegenerate: boolean;
}) {
  const [code, setCode] = useState(initial);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      <ShareInvite code={code} householdName={householdName} />
      <p className="text-sm text-muted-foreground">
        Anyone with this code can join after creating an account. It changes when you remove someone
        {canRegenerate ? "; regenerate it yourself if it leaks." : "."}
      </p>
      {canRegenerate ? (
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="ghost" className="self-start" disabled={pending} />}>
            <RefreshCwIcon data-icon="inline-start" className={cn(pending && "animate-spin")} /> Regenerate code
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Regenerate the invite code?</AlertDialogTitle>
              <AlertDialogDescription>
                <span className="tnum font-semibold tracking-widest text-foreground">{code}</span> stops working straight away,
                including for anyone you have already sent it to. Nobody already in the household is affected.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep this code</AlertDialogCancel>
              <AlertDialogAction
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await runAction(() => regenerateInviteCode(), ACTION_FAILED);
                    if (!res.ok) toast.error(res.error, { id: res.error });
                    else {
                      setCode(res.data.code);
                      toast.success("New invite code — the old one no longer works");
                    }
                  })
                }
              >
                Regenerate
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}

// --- Members -----------------------------------------------------------------

export type SettingsMember = {
  id: string;
  displayName: string;
  color: string;
  role: "owner" | "member";
  /** Only sent to the owner. */
  email: string | null;
  /** "Member since" — start of their first period, YYYY-MM-DD (null if unknown). */
  since: string | null;
  /** The first stay's end, when it has one: "member since" can't move past it. */
  sinceLimit: string | null;
  /** YYYY-MM-DD, former members only. */
  leftOn: string | null;
  isMe: boolean;
};

export function MembersList({
  members,
  isOwner,
  canEditSince = isOwner,
}: {
  members: SettingsMember[];
  /** Show the owner actions (transfer, remove). */
  isOwner: boolean;
  /** Show the "member since" editor (the owner, for current and former members). */
  canEditSince?: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <ul className="divide-y">
      {members.map((m) => (
        <li key={m.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <MemberAvatar name={m.displayName} color={m.color} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="max-w-full truncate text-sm font-medium">
                {m.displayName}
                {m.isMe ? <span className="text-muted-foreground"> (you)</span> : null}
              </span>
              {m.role === "owner" ? (
                <Badge variant="secondary" className="h-5 gap-1 text-xs">
                  <CrownIcon /> Owner
                </Badge>
              ) : null}
            </div>
            <div className="truncate text-xs text-muted-foreground">{m.email}</div>
            {/* Dates on their own line, which may wrap: on a narrow screen they no longer cut the email off. */}
            {m.since || m.leftOn ? (
              <div className="text-xs text-muted-foreground">
                {[m.since ? `member since ${formatDateFull(m.since)}` : null, m.leftOn ? `left ${formatDateFull(m.leftOn)}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            ) : null}
          </div>
          {canEditSince ? <MemberSinceEditor member={m} /> : null}
          {isOwner && !m.isMe ? (
            <div className="flex gap-1">
              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Make ${m.displayName} owner`} disabled={pending} />}>
                  <CrownIcon />
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Make {m.displayName} the owner?</AlertDialogTitle>
                    <AlertDialogDescription>
                      They will be able to change household settings and manage members. You become a regular member.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const res = await runAction(() => transferOwnership(m.id), ACTION_FAILED);
                          if (!res.ok) toast.error(res.error, { id: res.error });
                          else toast.success(`${m.displayName} is now the owner`);
                        })
                      }
                    >
                      Transfer ownership
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.displayName}`} disabled={pending} className="text-destructive hover:text-destructive" />}>
                  <UserMinusIcon />
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove {m.displayName}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      They lose access to the household. Everything they paid for stays in the history and totals. The invite code
                      changes, so they can only come back if you share the new one.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      disabled={pending}
                      variant="destructive"
                      onClick={() =>
                        start(async () => {
                          const res = await runAction(() => removeMember(m.id), ACTION_FAILED);
                          if (!res.ok) toast.error(res.error, { id: res.error });
                          else toast.success(`${m.displayName} removed · new invite code ${res.data.inviteCode}`);
                        })
                      }
                    >
                      Remove
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * Owner: correct when someone started sharing the household's costs. Fair
 * share counts them from this date; moving it back to the household's first
 * date makes them a founder, who also shares anything recorded before it.
 */
function MemberSinceEditor({ member }: { member: SettingsMember }) {
  const [open, setOpen] = useState(false);
  const today = useToday();
  const form = useForm<MemberSinceInput>({
    resolver: zodResolver(memberSinceInput),
    defaultValues: { memberSince: member.since ?? todayISO() },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await runAction(() => setMemberSince(member.id, values));
    if (!res.ok) {
      const message = res.fieldErrors?.memberSince?.[0] ?? res.error;
      form.setError("memberSince", { message });
      return;
    }
    toast.success(`${member.displayName} counted from ${formatDateFull(values.memberSince)}`);
    form.reset(values);
    setOpen(false);
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // A cancelled edit is thrown away: reopening shows the stored date, not the abandoned one.
        if (!next) form.reset();
      }}
    >
      <DialogTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={`Change when ${member.displayName} became a member`} />}
      >
        <CalendarIcon />
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>When did {member.isMe ? "you" : member.displayName} join?</DialogTitle>
            <DialogDescription>
              The date shown as &ldquo;member since&rdquo; on People and in Settings. Set it to the household&apos;s first day if{" "}
              {member.isMe ? "you were" : "they were"} there from the start.
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={!!form.formState.errors.memberSince}>
            <FieldLabel htmlFor={`since-${member.id}`}>Member since</FieldLabel>
            <Input id={`since-${member.id}`} type="date" min={EARLIEST_ENTRY_DATE} max={member.sinceLimit ?? today} {...registerWithDefault(form, "memberSince")} />
            <FieldError errors={[form.formState.errors.memberSince]} />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
              {form.formState.isSubmitting ? <Spinner /> : null}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// --- Profile -----------------------------------------------------------------

/** What a screen reader says for each avatar colour (not "hash two a seven eight d six"). */
const COLOR_NAMES: Record<string, string> = {
  "#2a78d6": "Blue",
  "#b9480f": "Burnt orange",
  "#1baf7a": "Aqua",
  "#eda100": "Yellow",
  "#e87ba4": "Pink",
  "#008300": "Green",
  "#4a3aa7": "Violet",
  "#e34948": "Red",
};

export function ProfileForm({ displayName, color }: { displayName: string; color: string }) {
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileInput), defaultValues: { displayName, color } });
  const current = useWatch({ control: form.control, name: "color" });
  const name = useWatch({ control: form.control, name: "displayName" });
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await runAction(() => updateProfile(values));
    if (!res.ok) toast.error(res.error, { id: res.error });
    else {
      toast.success("Profile updated");
      form.reset(values);
    }
  });
  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <div className="flex items-center gap-4">
          <MemberAvatar name={name || "?"} color={current} size="lg" />
          <Field data-invalid={!!form.formState.errors.displayName} className="flex-1">
            <FieldLabel htmlFor="displayName">Display name</FieldLabel>
            <Input id="displayName" maxLength={TEXT_LIMITS.name} {...registerWithDefault(form, "displayName")} />
            <FieldError errors={[form.formState.errors.displayName]} />
          </Field>
        </div>
        <Field>
          <FieldLabel>Colour</FieldLabel>
          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label="Avatar colour"
            onKeyDown={(e) =>
              handleRadioGroupKeyDown(e, MEMBER_COLORS, (MEMBER_COLORS as readonly string[]).includes(current) ? (current as (typeof MEMBER_COLORS)[number]) : undefined, (c) =>
                form.setValue("color", c, { shouldDirty: true }),
              )
            }
          >
            {MEMBER_COLORS.map((c, index) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={current === c}
                tabIndex={radioTabIndex(current === c, index, (MEMBER_COLORS as readonly string[]).includes(current))}
                aria-label={COLOR_NAMES[c] ?? c}
                title={COLOR_NAMES[c] ?? c}
                onClick={() => form.setValue("color", c, { shouldDirty: true })}
                className={cn(
                  // The outline carries the 3:1 for the lighter swatches (yellow, pink, aqua) on the page.
                  "size-8 rounded-full border border-foreground/40 ring-offset-2 ring-offset-background transition-transform hover:scale-110 touch:size-11",
                  current === c && "ring-2 ring-foreground",
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <FieldDescription>Used for your avatar, so people can tell who paid at a glance.</FieldDescription>
        </Field>
        <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty} className="self-start">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Save
        </Button>
      </FieldGroup>
    </form>
  );
}
