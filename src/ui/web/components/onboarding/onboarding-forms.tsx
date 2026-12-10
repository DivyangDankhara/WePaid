"use client";

import { runAction } from "@/ui/web/lib/run-action";
import { registerWithDefault } from "@/ui/web/lib/register-with-default";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createHousehold, joinHousehold } from "@/interface/web/actions/household";
import { Button } from "@/ui/web/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/ui/web/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/ui/web/components/ui/tabs";
import { CURRENCIES } from "@wepaid/core/domain/constants";
import { householdInput, inviteCodeInput, type HouseholdInput, TEXT_LIMITS } from "@wepaid/core/application/validation";

/** `join`: open on "Join with a code" (they arrived with an invite), with `code` filled in when known. */
export function OnboardingForms({ join = false, code = null }: { join?: boolean; code?: string | null }) {
  return (
    <Tabs defaultValue={join ? "join" : "create"}>
      <TabsList className="w-full">
        <TabsTrigger value="create" className="flex-1">
          Create a household
        </TabsTrigger>
        <TabsTrigger value="join" className="flex-1">
          Join with a code
        </TabsTrigger>
      </TabsList>
      <TabsContent value="create" className="mt-4">
        <CreateForm />
      </TabsContent>
      <TabsContent value="join" className="mt-4">
        <JoinForm initialCode={code ?? ""} autoFocus={join} />
      </TabsContent>
    </Tabs>
  );
}

/** This device's IANA zone, e.g. "Asia/Kolkata"; undefined lets the server use its default. */
function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

function CreateForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<HouseholdInput>({
    resolver: zodResolver(householdInput),
    defaultValues: { name: "", currency: "INR" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    // The household's "today" follows the zone of whoever sets it up; the owner can change it in Settings.
    const res = await runAction(() => createHousehold({ ...values, timeZone: browserTimeZone() }));
    // A successful create redirects server-side; we only get here on failure.
    if (res && !res.ok) setServerError(res.error);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>New household</CardTitle>
        <CardDescription>You will be the owner and get an invite code to share.</CardDescription>
      </CardHeader>
      <CardContent>
        <form id="create-household" onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor="hh-name">Household name</FieldLabel>
              <Input id="hh-name" maxLength={TEXT_LIMITS.name} placeholder="e.g. 12B Rosewood, The Sharmas" autoFocus {...registerWithDefault(form, "name")} />
              <FieldError errors={[form.formState.errors.name]} />
            </Field>
            <Field data-invalid={!!form.formState.errors.currency}>
              <FieldLabel htmlFor="hh-currency">Currency</FieldLabel>
              <NativeSelect id="hh-currency" className="w-full" {...registerWithDefault(form, "currency")}>
                {CURRENCIES.map((c) => (
                  <NativeSelectOption key={c.code} value={c.code}>
                    {c.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldDescription>Every amount in the household uses this currency.</FieldDescription>
            </Field>
            {serverError ? <FieldError>{serverError}</FieldError> : null}
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter>
        <Button type="submit" form="create-household" disabled={form.formState.isSubmitting} className="w-full">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Create household
        </Button>
      </CardFooter>
    </Card>
  );
}

type JoinValues = z.input<typeof inviteCodeInput>;

function JoinForm({ initialCode, autoFocus }: { initialCode: string; autoFocus: boolean }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<JoinValues>({
    resolver: zodResolver(inviteCodeInput),
    defaultValues: { code: initialCode },
  });

  // No maxLength: codes arrive pasted from chat as "gb3r uy6y", " GB3R-UY6Y" … and a limit would cut off
  // real characters before the schema strips the spacing. What gets submitted is the normalised code.
  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    const res = await runAction(() => joinHousehold(values));
    if (res && !res.ok) setServerError(res.error);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Join a household</CardTitle>
        <CardDescription>
          {/* Arrived from an invite link: the code is already filled in below. */}
          {initialCode ? "Your invite code is filled in. Check it and join." : "Ask whoever set it up for the 8-character invite code."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form id="join-household" onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!form.formState.errors.code}>
              <FieldLabel htmlFor="invite-code">Invite code</FieldLabel>
              <Input
                id="invite-code"
                placeholder="ABCD2345"
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                autoFocus={autoFocus}
                className="tnum h-11 text-center text-lg font-semibold tracking-[0.3em] uppercase sm:text-lg touch:text-lg"
                {...registerWithDefault(form, "code")}
              />
              <FieldError errors={[form.formState.errors.code]} />
            </Field>
            {serverError ? <FieldError>{serverError}</FieldError> : null}
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter>
        <Button type="submit" form="join-household" disabled={form.formState.isSubmitting} className="w-full">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Join household
        </Button>
      </CardFooter>
    </Card>
  );
}
