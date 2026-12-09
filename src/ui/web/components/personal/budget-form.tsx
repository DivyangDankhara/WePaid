"use client";

import { runAction } from "@/ui/web/lib/run-action";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { updatePersonalBudget } from "@/interface/web/actions/personal";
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
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { CURRENCIES } from "@wepaid/core/domain/constants";
import { currencySymbol, toInputValue } from "@wepaid/core/domain/money";
import { personalBudgetInput, type PersonalBudgetInput } from "@wepaid/core/application/validation";

export function PersonalBudgetForm({
  monthlyBudgetMinor,
  currency,
  allowedCurrencies,
}: {
  monthlyBudgetMinor: number | null;
  currency: string;
  /** Currencies the ledger may switch to now (same decimals once spending or category budgets exist). */
  allowedCurrencies: string[];
}) {
  const initialBudget = monthlyBudgetMinor != null ? toInputValue(monthlyBudgetMinor, currency) : "";
  const form = useForm<PersonalBudgetInput>({
    resolver: zodResolver(personalBudgetInput),
    defaultValues: { monthlyBudget: initialBudget, currency },
  });
  const [confirming, setConfirming] = useState<PersonalBudgetInput | null>(null);
  const locked = allowedCurrencies.length < CURRENCIES.length;
  const label = (code: string) => CURRENCIES.find((c) => c.code === code)?.label ?? code;

  const save = async (values: PersonalBudgetInput) => {
    const res = await runAction(() => updatePersonalBudget(values));
    if (!res.ok) {
      toast.error(res.error, { id: res.error });
      const budgetError = res.fieldErrors?.monthlyBudget?.[0];
      if (budgetError) form.setError("monthlyBudget", { message: budgetError });
      return;
    }
    toast.success(values.currency !== currency ? `Budget saved — amounts now read in ${values.currency}` : "Budget saved");
    form.reset(values);
  };
  // A currency change relabels every amount; ask first.
  const onSubmit = form.handleSubmit(async (values) => {
    if (values.currency !== currency) setConfirming(values);
    else await save(values);
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <Field data-invalid={!!form.formState.errors.monthlyBudget}>
          <FieldLabel htmlFor="overall-budget">Monthly budget</FieldLabel>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
              {currencySymbol(currency)}
            </span>
            {/* defaultValue so the server-rendered field already shows the budget before hydration */}
            <Input
              id="overall-budget"
              inputMode="decimal"
              className="pl-7"
              placeholder="No budget"
              defaultValue={initialBudget}
              aria-invalid={!!form.formState.errors.monthlyBudget}
              {...form.register("monthlyBudget")}
            />
          </div>
          <FieldDescription>Your total personal spend per month. Category budgets sit underneath it.</FieldDescription>
          <FieldError errors={[form.formState.errors.monthlyBudget]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="personal-currency">Currency</FieldLabel>
          {/* 16px on phones so iOS doesn't zoom in (the primitive's <select> is text-sm everywhere). */}
          <NativeSelect id="personal-currency" className="w-full max-md:[&>select]:text-base" {...form.register("currency")}>
            {CURRENCIES.map((c) => {
              const allowed = c.code === currency || allowedCurrencies.includes(c.code);
              return (
                <NativeSelectOption key={c.code} value={c.code} disabled={!allowed}>
                  {c.label}
                  {allowed ? "" : " — different decimals"}
                </NativeSelectOption>
              );
            })}
          </NativeSelect>
          <FieldDescription>
            {locked
              ? "Amounts are relabelled, not converted. Currencies with a different number of decimals are locked because you have spending or category budgets recorded."
              : "Amounts are relabelled, not converted. Once you record spending, only currencies with the same number of decimals can be chosen."}
          </FieldDescription>
        </Field>
        <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty} className="self-start">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Save
        </Button>
      </FieldGroup>
      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Show your personal amounts in {confirming ? label(confirming.currency) : ""}?</AlertDialogTitle>
            <AlertDialogDescription>
              Amounts are relabelled, not converted: every personal expense and budget keeps its number and only the currency
              changes. Use this to fix a wrong currency, not to convert money.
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
              Relabel amounts
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
