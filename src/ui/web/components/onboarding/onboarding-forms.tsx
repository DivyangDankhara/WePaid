"use client";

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
import { CURRENCIES } from "@/domain/constants";
import { householdInput, inviteCodeInput, type HouseholdInput } from "@/application/validation";

export function OnboardingForms() {
  return (
    <Tabs defaultValue="create">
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
        <JoinForm />
      </TabsContent>
    </Tabs>
  );
}

function CreateForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<HouseholdInput>({
    resolver: zodResolver(householdInput),
    defaultValues: { name: "", currency: "INR" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    const res = await createHousehold(values);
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
              <Input id="hh-name" placeholder="e.g. 12B Rosewood, The Sharmas" autoFocus {...form.register("name")} />
              <FieldError errors={[form.formState.errors.name]} />
            </Field>
            <Field data-invalid={!!form.formState.errors.currency}>
              <FieldLabel htmlFor="hh-currency">Currency</FieldLabel>
              <NativeSelect id="hh-currency" className="w-full" {...form.register("currency")}>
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

function JoinForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<JoinValues>({
    resolver: zodResolver(inviteCodeInput),
    defaultValues: { code: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    const res = await joinHousehold(values);
    if (res && !res.ok) setServerError(res.error);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Join a household</CardTitle>
        <CardDescription>Ask whoever set it up for the 8-character invite code.</CardDescription>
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
                autoCorrect="off"
                spellCheck={false}
                maxLength={8}
                className="tnum text-center text-lg font-semibold tracking-[0.3em] uppercase"
                {...form.register("code")}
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
