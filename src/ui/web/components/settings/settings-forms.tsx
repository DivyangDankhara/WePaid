"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckIcon, CopyIcon, CrownIcon, RefreshCwIcon, UserMinusIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  regenerateInviteCode,
  removeMember,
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { CURRENCIES, MEMBER_COLORS } from "@/domain/constants";
import { householdInput, profileInput, type HouseholdInput, type ProfileInput } from "@/application/validation";

// --- Household -----------------------------------------------------------------

export function HouseholdForm({ name, currency, canEdit }: { name: string; currency: string; canEdit: boolean }) {
  const form = useForm<HouseholdInput>({ resolver: zodResolver(householdInput), defaultValues: { name, currency } });
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await updateHousehold(values);
    if (!res.ok) toast.error(res.error);
    else {
      toast.success("Household updated");
      form.reset(values);
    }
  });
  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <Field data-invalid={!!form.formState.errors.name}>
          <FieldLabel htmlFor="hh-name">Name</FieldLabel>
          <Input id="hh-name" disabled={!canEdit} {...form.register("name")} />
          <FieldError errors={[form.formState.errors.name]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="hh-currency">Currency</FieldLabel>
          <NativeSelect id="hh-currency" className="w-full" disabled={!canEdit} {...form.register("currency")}>
            {CURRENCIES.map((c) => (
              <NativeSelectOption key={c.code} value={c.code}>
                {c.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription>
            {canEdit
              ? "Changing currency only changes how amounts are displayed — stored values are not converted."
              : "Only the owner can change these."}
          </FieldDescription>
        </Field>
        {canEdit ? (
          <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty} className="self-start">
            {form.formState.isSubmitting ? <Spinner /> : null}
            Save
          </Button>
        ) : null}
      </FieldGroup>
    </form>
  );
}

// --- Invite code -----------------------------------------------------------------

export function InviteCode({ code: initial, canRegenerate }: { code: string; canRegenerate: boolean }) {
  const [code, setCode] = useState(initial);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy — select the code and copy it manually");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <code className="tnum rounded-lg bg-muted px-4 py-2 text-2xl font-semibold tracking-[0.25em] select-all">{code}</code>
        <Button variant="outline" onClick={copy}>
          {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
          {copied ? "Copied" : "Copy"}
        </Button>
        {canRegenerate ? (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await regenerateInviteCode();
                if (!res.ok) toast.error(res.error);
                else {
                  setCode(res.data.code);
                  toast.success("New invite code — the old one no longer works");
                }
              })
            }
          >
            <RefreshCwIcon data-icon="inline-start" className={cn(pending && "animate-spin")} /> Regenerate
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        Anyone with this code can join after creating an account. Regenerate it if it leaks.
      </p>
    </div>
  );
}

// --- Members -----------------------------------------------------------------

export type SettingsMember = {
  id: string;
  displayName: string;
  color: string;
  role: "owner" | "member";
  email: string;
  joinedAt: string;
  isMe: boolean;
};

export function MembersList({ members, isOwner }: { members: SettingsMember[]; isOwner: boolean }) {
  const [pending, start] = useTransition();
  return (
    <ul className="divide-y">
      {members.map((m) => (
        <li key={m.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <MemberAvatar name={m.displayName} color={m.color} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-medium">
                {m.displayName}
                {m.isMe ? <span className="text-muted-foreground"> (you)</span> : null}
              </span>
              {m.role === "owner" ? (
                <Badge variant="secondary" className="h-4 gap-1 text-[10px]">
                  <CrownIcon /> Owner
                </Badge>
              ) : null}
            </div>
            <div className="truncate text-xs text-muted-foreground">
              {m.email} · joined {m.joinedAt}
            </div>
          </div>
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
                      onClick={() =>
                        start(async () => {
                          const res = await transferOwnership(m.id);
                          if (!res.ok) toast.error(res.error);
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
                <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.displayName}`} disabled={pending} />}>
                  <UserMinusIcon />
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove {m.displayName}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      They lose access to the household. Everything they paid for stays in the history and totals. They can rejoin
                      with the invite code.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() =>
                        start(async () => {
                          const res = await removeMember(m.id);
                          if (!res.ok) toast.error(res.error);
                          else toast.success(`${m.displayName} removed`);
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

// --- Profile -----------------------------------------------------------------

export function ProfileForm({ displayName, color }: { displayName: string; color: string }) {
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileInput), defaultValues: { displayName, color } });
  const current = useWatch({ control: form.control, name: "color" });
  const name = useWatch({ control: form.control, name: "displayName" });
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await updateProfile(values);
    if (!res.ok) toast.error(res.error);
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
            <Input id="displayName" {...form.register("displayName")} />
            <FieldError errors={[form.formState.errors.displayName]} />
          </Field>
        </div>
        <Field>
          <FieldLabel>Colour</FieldLabel>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Avatar colour">
            {MEMBER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={current === c}
                aria-label={c}
                onClick={() => form.setValue("color", c, { shouldDirty: true })}
                className={cn(
                  "size-8 rounded-full ring-offset-2 ring-offset-background transition-transform hover:scale-110",
                  current === c && "ring-2 ring-foreground",
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <FieldDescription>Used for your avatar and your bars in charts.</FieldDescription>
        </Field>
        <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty} className="self-start">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Save
        </Button>
      </FieldGroup>
    </form>
  );
}
