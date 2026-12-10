import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { orNotFound } from "@/ui/web/lib/or-not-found";
import { app } from "@/interface/app";
import { requireUser } from "@/interface/web/session";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { BalanceLabel, BalanceSummary } from "@/ui/web/components/friends/balance";
import { GroupForm, GroupSettleUp } from "@/ui/web/components/friends/friend-forms";
import { SharedActivityList } from "@/ui/web/components/friends/shared-expense-list";
import { Button } from "@/ui/web/components/ui/button";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const ctx = await requireUser();
  const { group } = await orNotFound(app.friends.getGroup(ctx, (await params).id, { limit: 1 }));
  return { title: group.name };
}

const PAGE = 50;

export default async function GroupDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** `?show=N` — how much history to load (each "Show older" adds a page). */
  searchParams: Promise<{ show?: string }>;
}) {
  const [{ id }, { show }] = await Promise.all([params, searchParams]);
  const ctx = await requireUser();
  const limit = Math.max(PAGE, Math.trunc(Number(show)) || PAGE);
  const [{ group, expenses, settlements, totals, balances, hasMoreExpenses, hasMoreSettlements }, participants] = await Promise.all([
    orNotFound(app.friends.getGroup(ctx, id, { limit })),
    app.friends.listParticipants(ctx),
  ]);
  /** Members you are not friends with still show in the editor — they stay unless you untick them. */
  const known = new Set(participants.map((p) => p.userId));
  const people = [...participants, ...group.members.filter((m) => m.userId !== ctx.userId && !known.has(m.userId))];
  const currency = group.currency;
  const owing = balances.filter((b) => b.balances.length > 0);

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="text-3xl">{group.emoji}</span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{group.name}</h1>
            <p className="text-sm text-muted-foreground">
              {group.members.length} {group.members.length === 1 ? "person" : "people"} ·{" "}
              {group.members.map((m) => (m.userId === ctx.userId ? "you" : m.name)).join(", ")}
            </p>
          </div>
        </div>
        <Button render={<Link href={`/friends/new?group=${group.id}`} />}>
          <PlusIcon data-icon="inline-start" /> Add shared expense
        </Button>
      </div>

      <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5">
        <BalanceSummary totals={totals} currency={currency} />
        <p className="mt-2 text-xs text-muted-foreground">In this group only.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
        <SectionCard title="Activity" description="Everything shared in this group">
          <SharedActivityList
            expenses={expenses}
            settlements={settlements}
            meId={ctx.userId}
            showGroup={false}
            hasMoreExpenses={hasMoreExpenses}
            hasMoreSettlements={hasMoreSettlements}
            olderHref={`/friends/groups/${group.id}?show=${limit + PAGE}`}
          />
        </SectionCard>

        <div className="flex flex-col gap-4">
          <SectionCard title="Balances">
            {owing.length === 0 ? (
              <p className="text-sm text-muted-foreground">Everyone is square.</p>
            ) : (
              <ul className="divide-y">
                {owing.map((b) => (
                  <li key={b.userId} className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0">
                    <MemberAvatar name={b.name} color={b.color} size="xs" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium" title={b.name}>{b.name}</span>
                    <BalanceLabel balances={b.balances} size="sm" className="shrink-0 items-end text-right" />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {owing.length > 0 ? (
            <SectionCard title="Settle up" description="Record a payment inside this group">
              <GroupSettleUp members={owing} currency={currency} groupId={group.id} />
            </SectionCard>
          ) : null}

          <SectionCard title="Group settings">
            <GroupForm
              people={people}
              deletable={expenses.length === 0 && settlements.length === 0}
              currency={currency}
              group={{
                id: group.id,
                name: group.name,
                emoji: group.emoji,
                currency: group.currency,
                memberIds: group.members.filter((m) => m.userId !== ctx.userId).map((m) => m.userId),
              }}
            />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
