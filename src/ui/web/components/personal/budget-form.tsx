"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { updatePersonalBudget } from "@/interface/web/actions/personal";
import { Button } from "@/ui/web/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { CURRENCIES } from "@/domain/constants";
import { currencySymbol, toInputValue } from "@/domain/money";
import { personalBudgetInput, type PersonalBudgetInput } from "@/application/validation";

export function PersonalBudgetForm({ monthlyBudgetMinor, currency }: { monthlyBudgetMinor: number | null; currency: string }) {
  const initialBudget = monthlyBudgetMinor != null ? toInputValue(monthlyBudgetMinor, currency) : "";
  const form = useForm<PersonalBudgetInput>({
    resolver: zodResolver(personalBudgetInput),
    defaultValues: { monthlyBudget: initialBudget, currency },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await updatePersonalBudget(values);
    if (!res.ok) toast.error(res.error);
    else {
      toast.success("Budget saved");
      form.reset(values);
    }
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
              {...form.register("monthlyBudget")}
            />
          </div>
          <FieldDescription>Your total personal spend per month. Category budgets sit underneath it.</FieldDescription>
          <FieldError errors={[form.formState.errors.monthlyBudget]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="personal-currency">Currency</FieldLabel>
          <NativeSelect id="personal-currency" className="w-full" {...form.register("currency")}>
            {CURRENCIES.map((c) => (
              <NativeSelectOption key={c.code} value={c.code}>
                {c.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty} className="self-start">
          {form.formState.isSubmitting ? <Spinner /> : null}
          Save
        </Button>
      </FieldGroup>
    </form>
  );
}
