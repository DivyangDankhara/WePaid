import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { orNotFound } from "@/ui/web/lib/or-not-found";
import { app } from "@/interface/app";
import { requireUser } from "@/interface/web/session";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { BalanceSentence } from "@/ui/web/components/friends/balance";
import { RemoveFriendButton, SendFriendRequestButton, SettleUpForm } from "@/ui/web/components/friends/friend-forms";
import { SharedActivityList } from "@/ui/web/components/friends/shared-expense-list";
import { Badge } from "@/ui/web/components/ui/badge";
import { Button } from "@/ui/web/components/ui/button";

// Resolved before the streamed shell, so an unknown person is a real 404 (and the tab says who it is).
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const ctx = await requireUser();
  const { friend } = await orNotFound(app.friends.friendLedger(ctx, (await params).id, { limit: 1 }));
  return { title: friend.name };
}

/** Everything you have shared with one person, and the balance it adds up to. */
const PAGE = 50;

export default async function FriendDetailPage({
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
  const { friend, canShare, currency, balances, expenses, settlements, hasMoreExpenses, hasMoreSettlements } = await orNotFound(app.friends.friendLedger(
    ctx,
    id,
    { limit },
  ));
  const friends = await app.friends.listFriends(ctx);
  const friendship = friends.find((f) => f.userId === id);

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <MemberAvatar name={friend.name} color={friend.color} size="lg" />
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{friend.name}</h1>
            <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {friend.email}
              {friend.viaHousehold ? <Badge variant="outline">Household</Badge> : null}
            </div>
          </div>
        </div>
        {canShare ? (
          <Button render={<Link href={`/friends/new?with=${friend.userId}`} />}>
            <PlusIcon data-icon="inline-start" /> Add shared expense
          </Button>
        ) : null}
      </div>

      <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5">
        <BalanceSentence balances={balances} name={friend.name} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
        <SectionCard title="Shared history" description="Expenses and settlements between the two of you">
          <SharedActivityList
            expenses={expenses}
            settlements={settlements}
            meId={ctx.userId}
            pairWith={friend}
            hasMoreExpenses={hasMoreExpenses}
            hasMoreSettlements={hasMoreSettlements}
            olderHref={`/friends/${friend.userId}?show=${limit + PAGE}`}
          />
        </SectionCard>

        <div className="flex flex-col gap-4">
          <SectionCard title="Settle up" description={balances.length === 0 ? "Nothing outstanding" : "Record a payment between you"}>
            <SettleUpForm
              key={balances.map((b) => `${b.currency}${b.amountMinor}`).join()}
              other={friend}
              balances={balances}
              currency={currency}
            />
          </SectionCard>

          {friendship ? (
            <SectionCard title="Friendship">
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm text-muted-foreground">
                  Removing {friend.name} keeps your shared history, but they leave your friends list. You have to be square first.
                </p>
                <RemoveFriendButton
                  friendshipId={friendship.friendshipId}
                  name={friend.name}
                  blockedReason={balances.length ? `Settle up with ${friend.name} first: there is still money between you.` : undefined}
                />
              </div>
            </SectionCard>
          ) : friend.viaHousehold ? (
            <p className="text-sm text-muted-foreground">
              {friend.name} is in your household, so they are always available for a shared expense.
            </p>
          ) : !canShare ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                You are not friends with {friend.name}, but you share history, so you can still see and settle what is between you. Add them as a
                friend to split something new.
              </p>
              <SendFriendRequestButton userId={friend.userId} name={friend.name} />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
