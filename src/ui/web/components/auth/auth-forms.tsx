"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/ui/web/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/ui/web/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { PasswordInput } from "@/ui/web/components/ui/password-input";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { signIn, signUp } from "@/ui/web/lib/auth-client";
import { withNext } from "@/ui/web/components/auth/next-path";
import { signInInput, signUpInput, type SignInInput, type SignUpInput } from "@wepaid/core/application/validation";
import { useHydrated } from "@/ui/web/lib/use-hydrated";

const linkClass = "font-medium text-foreground underline underline-offset-4 hover:no-underline touch:py-3";

/** `next`: a same-site path (already checked by the page) to return to after signing in. */
export function LoginForm({ next = null }: { next?: string | null }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInInput),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    const { error } = await signIn.email({ email: values.email, password: values.password });
    if (error) {
      setServerError(error.message ?? "Could not sign in");
      return;
    }
    router.push(next ?? "/home");
    router.refresh();
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold">Welcome back</h1>
        </CardTitle>
        <CardDescription>{next ? "Sign in to pick up where you left off." : "Sign in to your household."}</CardDescription>
      </CardHeader>
      <CardContent>
        <form id="login" method="post" onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!form.formState.errors.email}>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input id="email" type="email" autoComplete="email" inputMode="email" {...form.register("email")} />
              <FieldError errors={[form.formState.errors.email]} />
            </Field>
            <Field data-invalid={!!form.formState.errors.password}>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <PasswordInput id="password" autoComplete="current-password" {...form.register("password")} />
              <FieldError errors={[form.formState.errors.password]} />
            </Field>
            {serverError ? <FieldError>{serverError}</FieldError> : null}
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="flex-col items-stretch gap-3">
        <Button type="submit" form="login" disabled={!hydrated || form.formState.isSubmitting} className="w-full">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Sign in
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          New here?{" "}
          <Link href={withNext("/signup", next)} className="font-medium text-foreground underline-offset-4 hover:underline touch:py-3">
            Create an account
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}

/**
 * `join`: they came to join a household (an invite code), so the copy says so
 * and onboarding opens on its Join tab — with `code` filled in when known.
 */
export function SignupForm({ next = null, join = false, code = null }: { next?: string | null; join?: boolean; code?: string | null }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const hydrated = useHydrated();
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpInput),
    defaultValues: { name: "", email: "", password: "" },
  });

  const onboarding = join ? `/onboarding?join=1${code ? `&code=${encodeURIComponent(code)}` : ""}` : "/onboarding";
  // Someone who already has an account signs in instead, and still lands where they were going.
  const signInHref = withNext("/login", next ?? (join ? onboarding : null));

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    setEmailTaken(false);
    const { error } = await signUp.email({ name: values.name, email: values.email, password: values.password });
    if (error) {
      if (error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" || error.code === "USER_ALREADY_EXISTS") setEmailTaken(true);
      // The server enforces the same rules as the form; show its answer on the field it is about.
      else if (error.code === "INVALID_NAME") form.setError("name", { message: error.message });
      else if (error.code === "INVALID_PASSWORD") form.setError("password", { message: error.message });
      else setServerError(error.message ?? "Could not create your account");
      return;
    }
    // A link to something that works without a household (a friend, your own money) goes straight
    // there; anything else needs a household first, so onboarding.
    router.push(next && !join && /^\/(friends|me|account|profile)(\/|\?|$)/.test(next) ? next : onboarding);
    router.refresh();
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold">{join ? "Create your account to join" : "Create your account"}</h1>
        </CardTitle>
        <CardDescription>
          {join
            ? code
              ? "Your invite code comes with you: next, check it and join."
              : "Next you’ll enter the invite code you were sent, and you’re in."
            : "Then create a household or join one with an invite code."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form id="signup" method="post" onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor="name">Your name</FieldLabel>
              <Input id="name" autoComplete="name" placeholder="As the household knows you" {...form.register("name")} />
              <FieldError errors={[form.formState.errors.name]} />
            </Field>
            <Field data-invalid={!!form.formState.errors.email || emailTaken}>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input id="email" type="email" autoComplete="email" inputMode="email" {...form.register("email")} />
              <FieldError errors={[form.formState.errors.email]} />
              {emailTaken ? (
                <FieldError>
                  An account with this email already exists.{" "}
                  <Link href={signInHref} className={linkClass}>
                    Sign in instead
                  </Link>
                </FieldError>
              ) : null}
            </Field>
            <Field data-invalid={!!form.formState.errors.password}>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
              <FieldError errors={[form.formState.errors.password]} />
            </Field>
            {serverError ? <FieldError>{serverError}</FieldError> : null}
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="flex-col items-stretch gap-3">
        <Button type="submit" form="signup" disabled={!hydrated || form.formState.isSubmitting} className="w-full">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Create account
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Already have one?{" "}
          <Link href={signInHref} className="font-medium text-foreground underline-offset-4 hover:underline touch:py-3">
            Sign in
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}
