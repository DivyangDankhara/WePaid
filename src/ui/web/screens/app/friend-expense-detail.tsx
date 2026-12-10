import type { Metadata } from "next";
import { formatDateFull } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import { orNotFound } from "@/ui/web/lib/or-not-found";
import { app } from "@/interface/app";
import { requireUser } from "@/interface/web/session";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { SharedExpenseForm } from "@/ui/web/components/friends/shared-expense-form";
import { ShareBreakdown } from "@/ui/web/components/friends/shared-expense-list";
import { DeleteSharedExpenseButton } from "@/ui/web/components/friends/delete-shared-expense";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const ctx = await requireUser();
  const expense = await orNotFound(app.friends.getExpense(ctx, (await params).id));
  return { title: expense.label || "Shared expense" };
}

export default async function SharedExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireUser();
  const expense = await orNotFound(app.friends.getExpense(ctx, id));
  const [me, participants, groups] = await Promise.all([app.friends.self(ctx), app.friends.listParticipants(ctx), app.friends.listGroups(ctx)]);

  /**
   * Everyone already on the expense has to be pickable, friend or not — the
   * form can only keep people it can show, and editing must never drop anyone.
   */
  const known = new Set([ctx.userId, ...participants.map((p) => p.userId)]);
  // Where this expense lives: its group, else the one other person on it, else Friends.
  const others = expense.shares.map((sh) => sh.userId).filter((id) => id !== ctx.userId);
  const homeOf = expense.groupId ? `/friends/groups/${expense.groupId}` : others.length === 1 ? `/friends/${others[0]}` : "/friends";
  const extras = expense.shares.filter((s) => !known.has(s.userId)).map((s) => ({ userId: s.userId, name: s.name, color: s.color }));
  // An expense saved before the payer rule may have a payer with no share row; they still have to be shown.
  if (!known.has(expense.paidByUserId) && !extras.some((p) => p.userId === expense.paidByUserId)) {
    extras.push({ userId: expense.paidBy.userId, name: expense.paidBy.name, color: "#8a8a8a" });
  }
  const people = [...participants, ...extras];
  /** One colour per person across the page: yours, your housemates' household colours, everyone else's identity colour. */
  const colors = Object.fromEntries([me, ...people].map((p) => [p.userId, p.color]));
  /** Likewise the expense's own group, even if you are not in it (any more). */
  const formGroups = groups.map((g) => ({ id: g.id, name: g.name, emoji: g.emoji, currency: g.currency, members: g.members }));
  if (expense.group && !formGroups.some((g) => g.id === expense.group!.id)) {
    formGroups.push({ ...expense.group, currency: expense.currency, members: [] });
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 py-4">
      <PageHeader
        title={expense.label || "Shared expense"}
        description={`${formatMoney(expense.amountMinor, expense.currency)} · ${formatDateFull(expense.date)} · ${
          expense.paidByUserId === ctx.userId ? "you" : expense.paidBy.name
        } paid`}
        actions={<DeleteSharedExpenseButton id={expense.id} then={homeOf} />}
      />

      <SectionCard title="Split">
        <ShareBreakdown expense={expense} meId={ctx.userId} colors={colors} />
        {expense.note ? <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">{expense.note}</p> : null}
      </SectionCard>

      <SectionCard title="Edit">
        <SharedExpenseForm
          me={me}
          people={people}
          groups={formGroups}
          defaultCurrency={expense.currency}
          expense={{
            id: expense.id,
            groupId: expense.groupId,
            paidByUserId: expense.paidByUserId,
            amountMinor: expense.amountMinor,
            currency: expense.currency,
            date: expense.date,
            label: expense.label,
            note: expense.note,
            splitMode: expense.splitMode,
            shares: expense.shares.map((s) => ({ userId: s.userId, shareMinor: s.shareMinor })),
          }}
        />
      </SectionCard>
    </div>
  );
}
