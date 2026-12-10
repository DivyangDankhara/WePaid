import type { Metadata } from "next";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { PersonalBudgetForm } from "@/ui/web/components/personal/budget-form";
import { CategoryManager } from "@/ui/web/components/personal/category-manager";

import { formatMonthLong } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import { app } from "@/interface/app";
import { requirePersonal } from "@/interface/web/session";

export const metadata: Metadata = { title: "Categories & budgets" };

export default async function CategoriesPage() {
  const ctx = await requirePersonal();
  const { profile } = ctx;
  // Same read-model as GET /api/v1/me/summary.
  const [s, allowedCurrencies] = await Promise.all([app.summaries.personal(ctx), app.personal.allowedCurrencies(ctx)]);
  const thisMonth = s.month;
  const overall = s.overall;
  const spend = s.categories;
  const deletableIds = await app.personal.deletableCategoryIds(ctx);
  const budgeted = spend.filter((c) => !c.isArchived && c.monthlyBudgetMinor).reduce((sum, c) => sum + (c.monthlyBudgetMinor ?? 0), 0);

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader title="Categories & budgets" description="How your personal spending is grouped, and what you allow yourself per month." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.6fr]">
        <SectionCard
          title="Overall budget"
          description={
            overall.budget
              ? `${formatMonthLong(thisMonth)}: ${formatMoney(overall.spent, profile.currency)} of ${formatMoney(overall.budget, profile.currency)}`
              : "Optional overall limit"
          }
        >
          <PersonalBudgetForm
            // Remount after a currency change so the form re-reads what was saved.
            key={profile.currency}
            monthlyBudgetMinor={profile.monthlyBudgetMinor}
            currency={profile.currency}
            allowedCurrencies={allowedCurrencies}
          />
          {budgeted > 0 ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Category budgets add up to {formatMoney(budgeted, profile.currency)}
              {overall.budget && budgeted > overall.budget ? " — more than your overall budget." : "."}
            </p>
          ) : null}
        </SectionCard>
        <SectionCard title="Categories" description={`Spend this month · ${formatMonthLong(thisMonth)}`}>
          <CategoryManager
            currency={profile.currency}
            categories={spend}
            deletableIds={deletableIds}
          />
        </SectionCard>
      </div>
    </div>
  );
}
