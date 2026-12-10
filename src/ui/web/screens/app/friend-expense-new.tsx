import type { Metadata } from "next";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { SharedExpenseForm } from "@/ui/web/components/friends/shared-expense-form";
import { app } from "@/interface/app";
import { requireUser } from "@/interface/web/session";

export const metadata: Metadata = { title: "Add shared expense" };

/** `?with=<userId>` pre-selects a person, `?group=<id>` a group. */
export default async function NewSharedExpensePage({
  searchParams,
}: {
  searchParams: Promise<{ with?: string; group?: string }>;
}) {
  const { with: withUserId, group: groupId } = await searchParams;
  const ctx = await requireUser();
  const [me, people, groups, currency] = await Promise.all([
    app.friends.self(ctx),
    app.friends.listParticipants(ctx),
    app.friends.listGroups(ctx),
    app.friends.defaultCurrency(ctx),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 py-4">
      <PageHeader title="Add shared expense" description="Only the people you pick can see it, and it never counts in household totals." />
      <SharedExpenseForm
        me={me}
        people={people}
        groups={groups.map((g) => ({ id: g.id, name: g.name, emoji: g.emoji, currency: g.currency, members: g.members }))}
        defaultCurrency={currency}
        defaultWithUserId={withUserId}
        defaultGroupId={groupId}
      />
    </div>
  );
}
