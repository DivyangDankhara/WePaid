import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { SectionCard } from "@/components/app/section-card";
import { PersonalBudgetForm } from "@/components/personal/budget-form";
import { CategoryManager } from "@/components/personal/category-manager";
import { budgetStatus, categorySpend } from "@/lib/budget";
import { currentMonthKey, formatMonthLong, monthRange, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getPersonalCategories, getPersonalExpenseRows, requirePersonal } from "@/lib/personal-queries";
import { filterRange, sumMinor } from "@/lib/stats";

export const metadata: Metadata = { title: "Categories & budgets" };

export default async function CategoriesPage() {
  const { userId, profile } = await requirePersonal();
  const [categories, rows] = await Promise.all([getPersonalCategories(userId, { includeArchived: true }), getPersonalExpenseRows(userId)]);
  const today = todayISO();
  const thisMonth = currentMonthKey();
  const spend = categorySpend(rows, categories, thisMonth, today);
  const monthTotal = sumMinor(filterRange(rows, monthRange(thisMonth)));
  const overall = budgetStatus(profile.monthlyBudgetMinor, monthTotal, thisMonth, today);
  const budgeted = categories.filter((c) => !c.isArchived && c.monthlyBudgetMinor).reduce((s, c) => s + (c.monthlyBudgetMinor ?? 0), 0);

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader title="Categories & budgets" description="How your personal spending is grouped, and what you allow yourself per month." />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        <SectionCard
          title="Monthly budget"
          description={
            overall.budget
              ? `${formatMonthLong(thisMonth)}: ${formatMoney(overall.spent, profile.currency)} of ${formatMoney(overall.budget, profile.currency)}`
              : "Optional overall limit"
          }
        >
          <PersonalBudgetForm monthlyBudgetMinor={profile.monthlyBudgetMinor} currency={profile.currency} />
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
            categories={spend.map(({ category, spent, count, status }) => ({
              id: category.id,
              name: category.name,
              emoji: category.emoji,
              monthlyBudgetMinor: category.monthlyBudgetMinor,
              isArchived: category.isArchived,
              spent,
              count,
              status,
            }))}
          />
        </SectionCard>
      </div>
    </div>
  );
}
