"use client";

import { registerWithDefault } from "@/ui/web/lib/register-with-default";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { PasswordInput } from "@/ui/web/components/ui/password-input";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { authClient } from "@/ui/web/lib/auth-client";
import { useHydrated } from "@/ui/web/lib/use-hydrated";
import {
  accountNameInput,
  changePasswordInput,
  type AccountNameInput,
  type ChangePasswordInput, TEXT_LIMITS } from "@wepaid/core/application/validation";

// --- Account name --------------------------------------------------------------

export function AccountNameForm({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const form = useForm<AccountNameInput>({ resolver: zodResolver(accountNameInput), defaultValues: { name } });

  const onSubmit = form.handleSubmit(async (values) => {
    const { error } = await authClient.updateUser({ name: values.name });
    if (error) {
      toast.error(error.message ?? "Could not update your account");
      return;
    }
    toast.success("Account updated");
    form.reset(values);
    router.refresh();
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <Field data-invalid={!!form.formState.errors.name}>
          <FieldLabel htmlFor="account-name">Full name</FieldLabel>
          <Input id="account-name" maxLength={TEXT_LIMITS.name} autoComplete="name" {...registerWithDefault(form, "name")} />
          <FieldDescription>Your account name, as friends see it. A household can still call you something shorter.</FieldDescription>
          <FieldError errors={[form.formState.errors.name]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="account-email">Email</FieldLabel>
          <Input id="account-email" value={email} readOnly disabled />
          <FieldDescription>Used to sign in. Email changes are not supported yet.</FieldDescription>
        </Field>
        <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty} className="self-start">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Save
        </Button>
      </FieldGroup>
    </form>
  );
}

// --- Password --------------------------------------------------------------------

export function ChangePasswordForm() {
  const [done, setDone] = useState(false);
  const hydrated = useHydrated();
  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordInput),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const { error } = await authClient.changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
      revokeOtherSessions: true,
    });
    if (error) {
      form.setError("currentPassword", { message: error.message ?? "Could not change password" });
      return;
    }
    toast.success("Password changed — other devices were signed out");
    form.reset();
    setDone(true);
  });

  return (
    <form method="post" onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <Field data-invalid={!!form.formState.errors.currentPassword}>
          <FieldLabel htmlFor="current-password">Current password</FieldLabel>
          <PasswordInput id="current-password" autoComplete="current-password" {...registerWithDefault(form, "currentPassword")} />
          <FieldError errors={[form.formState.errors.currentPassword]} />
        </Field>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field data-invalid={!!form.formState.errors.newPassword}>
            <FieldLabel htmlFor="new-password">New password</FieldLabel>
            <PasswordInput id="new-password" autoComplete="new-password" {...registerWithDefault(form, "newPassword")} />
            <FieldError errors={[form.formState.errors.newPassword]} />
          </Field>
          <Field data-invalid={!!form.formState.errors.confirm}>
            <FieldLabel htmlFor="confirm-password">Repeat new password</FieldLabel>
            <PasswordInput id="confirm-password" autoComplete="new-password" {...registerWithDefault(form, "confirm")} />
            <FieldError errors={[form.formState.errors.confirm]} />
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" variant="outline" disabled={!hydrated || form.formState.isSubmitting}>
            {form.formState.isSubmitting ? <Spinner /> : null}
            Change password
          </Button>
          {done ? <span className="text-sm text-muted-foreground">Done.</span> : null}
        </div>
      </FieldGroup>
    </form>
  );
}
