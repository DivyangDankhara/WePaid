import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { LedgerSwitch } from "@/components/personal/ledger-switch";
import { PersonalExpenseForm } from "@/components/personal/personal-expense-form";
import { getCategoryRecency, getPersonalCategories, getPersonalLabelSuggestions, requirePersonal } from "@/lib/personal-queries";

export const metadata: Metadata = { title: "Add personal expense" };

export default async function NewPersonalExpensePage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { userId, profile } = await requirePersonal();
  const { category } = await searchParams;
  const [categories, recency, labelSuggestions] = await Promise.all([
    getPersonalCategories(userId),
    getCategoryRecency(userId),
    getPersonalLabelSuggestions(userId),
  ]);
  const ordered = [...categories].sort(
    (a, b) => (recency.get(b.id) ?? 0) - (recency.get(a.id) ?? 0) || a.sortOrder - b.sortOrder,
  );

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 py-4">
      <PageHeader title="Add expense" description="Just yours — not shared with the household." actions={<LedgerSwitch current="personal" />} />
      <PersonalExpenseForm
        categories={ordered}
        labelSuggestions={labelSuggestions}
        currency={profile.currency}
        defaultCategoryId={category && categories.some((c) => c.id === category) ? category : undefined}
        redirectTo="/me"
      />
    </div>
  );
}
