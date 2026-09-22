"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { authClient } from "@/ui/web/lib/auth-client";

// --- Account name --------------------------------------------------------------

const nameSchema = z.object({ name: z.string().trim().min(1, "Enter a name").max(60) });
type NameValues = z.input<typeof nameSchema>;

export function AccountNameForm({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const form = useForm<NameValues>({ resolver: zodResolver(nameSchema), defaultValues: { name } });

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
          <Input id="account-name" autoComplete="name" {...form.register("name")} />
          <FieldDescription>Your account name. Each household can still call you something shorter.</FieldDescription>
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

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "At least 8 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], error: "Passwords do not match" });
type PasswordValues = z.input<typeof passwordSchema>;

export function ChangePasswordForm() {
  const [done, setDone] = useState(false);
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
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
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <Field data-invalid={!!form.formState.errors.currentPassword}>
          <FieldLabel htmlFor="current-password">Current password</FieldLabel>
          <Input id="current-password" type="password" autoComplete="current-password" {...form.register("currentPassword")} />
          <FieldError errors={[form.formState.errors.currentPassword]} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={!!form.formState.errors.newPassword}>
            <FieldLabel htmlFor="new-password">New password</FieldLabel>
            <Input id="new-password" type="password" autoComplete="new-password" {...form.register("newPassword")} />
            <FieldError errors={[form.formState.errors.newPassword]} />
          </Field>
          <Field data-invalid={!!form.formState.errors.confirm}>
            <FieldLabel htmlFor="confirm-password">Repeat new password</FieldLabel>
            <Input id="confirm-password" type="password" autoComplete="new-password" {...form.register("confirm")} />
            <FieldError errors={[form.formState.errors.confirm]} />
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? <Spinner /> : null}
            Change password
          </Button>
          {done ? <span className="text-sm text-muted-foreground">Done.</span> : null}
        </div>
      </FieldGroup>
    </form>
  );
}
