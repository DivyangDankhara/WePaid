import type { Metadata } from "next";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { LedgerSwitch } from "@/ui/web/components/personal/ledger-switch";
import { carriedEntry } from "@/ui/web/lib/carried-entry";
import { openerPath } from "@/ui/web/lib/opener-path";
import { PersonalExpenseForm } from "@/ui/web/components/personal/personal-expense-form";
import { app } from "@/interface/app";
import { requirePersonal } from "@/interface/web/session";

export const metadata: Metadata = { title: "Add personal expense" };

export default async function NewPersonalExpensePage({ searchParams }: { searchParams: Promise<{ category?: string; amount?: string; date?: string; label?: string }> }) {
  const ctx = await requirePersonal();
  const { profile } = ctx;
  const params = await searchParams;
  const { category } = params;
  const carried = carriedEntry(params);
  const [ordered, labelSuggestions] = await Promise.all([app.personal.listCategoriesByRecency(ctx), app.personal.labels(ctx)]);
  const categories = ordered;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 py-4">
      <PageHeader title="Add expense" description={ctx.household ? "Just yours — not shared with the household." : "Just yours — nobody else sees it."} actions={ctx.household ? <LedgerSwitch current="personal" /> : undefined} />
      <PersonalExpenseForm
        categories={ordered}
        labelSuggestions={labelSuggestions}
        currency={profile.currency}
        defaultAmount={carried.amount}
        defaultDate={carried.date}
        defaultLabel={carried.label}
        defaultCategoryId={category && categories.some((c) => c.id === category) ? category : undefined}
        redirectTo={await openerPath(["/me", "/me/expenses"], "/me")}
      />
    </div>
  );
}
