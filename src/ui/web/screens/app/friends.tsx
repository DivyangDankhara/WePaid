import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, PlusIcon, UsersIcon } from "lucide-react";
import { app } from "@/interface/app";
import { requireUser } from "@/interface/web/session";
import { EmptyState } from "@/ui/web/components/app/empty-state";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { BalanceLabel, BalanceSummary, NetBadgeText } from "@/ui/web/components/friends/balance";
import { AddFriendForm, RequestActions } from "@/ui/web/components/friends/friend-forms";
import { Badge } from "@/ui/web/components/ui/badge";
import { Button } from "@/ui/web/components/ui/button";

export const metadata: Metadata = { title: "Friends" };

/** Balances, friends, pending requests and groups — the home of the third ledger. */
export default async function FriendsPage() {
  const ctx = await requireUser();
  const { currency, totals, friends, incoming, outgoing, groups } = await app.friends.overview(ctx);
  const hasAnything = friends.length > 0 || incoming.length > 0 || outgoing.length > 0 || groups.length > 0;

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-sm text-muted-foreground">Friends</div>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight sm:text-3xl">Shared with people, not the house</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" render={<Link href="/friends/groups/new" />}>
            New group
          </Button>
          <Button render={<Link href="/friends/new" />}>
            <PlusIcon data-icon="inline-start" /> Add shared expense
          </Button>
        </div>
      </div>

      {friends.length > 0 ? (
        <div className="rounded-xl border p-4 sm:p-5">
          <BalanceSummary totals={totals} currency={currency} />
        </div>
      ) : null}

      {incoming.length > 0 ? (
        <SectionCard title="Friend requests" description="Someone wants to share expenses with you">
          <ul className="divide-y">
            {incoming.map((r) => (
              <li key={r.friendshipId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <MemberAvatar name={r.user.name} color={r.user.color} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{r.user.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{r.user.email}</div>
                </div>
                <RequestActions friendshipId={r.friendshipId} incoming />
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <SectionCard
          title="People"
          description={friends.length > 0 ? "Tap someone to see what you have shared" : undefined}
        >
          {friends.length === 0 ? (
            <EmptyState
              icon={<UsersIcon />}
              title="No friends yet"
              description="Add someone by the email they signed up with. Household members are already available on a shared expense — they show up here once you share something."
            />
          ) : (
            <ul className="divide-y">
              {friends.map((f) => (
                <li key={f.userId}>
                  <Link href={`/friends/${f.userId}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-muted/60">
                    <MemberAvatar name={f.name} color={f.color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{f.name}</span>
                        {f.viaHousehold ? <Badge variant="outline" className="shrink-0 text-xs">Household</Badge> : null}
                      </div>
                      {f.email ? <div className="truncate text-xs text-muted-foreground">{f.email}</div> : null}
                    </div>
                    <BalanceLabel balances={f.balances} className="shrink-0 items-end text-right" />
                    <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {outgoing.length > 0 ? (
            <div className="mt-4 border-t pt-3">
              <div className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">Waiting to be accepted</div>
              <ul className="divide-y">
                {outgoing.map((r) => (
                  <li key={r.friendshipId} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                    <MemberAvatar name={r.user.name} color={r.user.color} size="xs" />
                    <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{r.user.email}</span>
                    <RequestActions friendshipId={r.friendshipId} incoming={false} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </SectionCard>

        <div className="flex flex-col gap-4">
          <SectionCard title="Add a friend">
            <AddFriendForm />
          </SectionCard>

          <SectionCard
            title="Groups"
            action={
              groups.length > 0 ? (
                <Button variant="ghost" size="sm" render={<Link href="/friends/groups/new" />}>
                  New
                </Button>
              ) : undefined
            }
          >
            {groups.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Groups keep a running total for a set of people — a trip, a flat, the regular dinner crowd.{" "}
                <Link href="/friends/groups/new" className="font-medium text-foreground underline-offset-2 hover:underline">
                  Create one
                </Link>
                .
              </p>
            ) : (
              <ul className="divide-y">
                {groups.map((g) => (
                  <li key={g.id}>
                    <Link href={`/friends/groups/${g.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/60">
                      <span className="text-xl">{g.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{g.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {g.memberCount} {g.memberCount === 1 ? "person" : "people"}
                        </div>
                      </div>
                      {g.balances.length > 0 ? (
                        <Badge variant="outline" className="h-auto shrink-0 whitespace-normal tnum">
                          <NetBadgeText balances={g.balances} />
                        </Badge>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      {!hasAnything ? (
        <p className="text-sm text-muted-foreground">
          Shared expenses are private to the people on them. They never appear in your household totals, even when everyone lives in the
          same house.
        </p>
      ) : null}
    </div>
  );
}
