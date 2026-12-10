"use client";

import { useState } from "react";
import { cn } from "cn";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { ExpenseSheet } from "@/ui/web/components/app/expense-sheet";
import type { FormItem, FormMember } from "@/ui/web/components/app/expense-form";
import { relativeDay } from "@wepaid/core/domain/dates";

export type ListExpense = {
  id: string;
  itemId: string;
  paidByMemberId: string;
  amountMinor: number;
  date: string;
  label: string | null;
  note: string | null;
  item: { id: string; name: string; emoji: string };
  paidBy: { id: string; displayName: string; color: string };
  /** Empty = the whole household. */
  participants?: { memberId: string; displayName: string; color: string }[];
};

type Props = {
  expenses: ListExpense[];
  items: FormItem[];
  members: FormMember[];
  labelSuggestions: Record<string, string[]>;
  currency: string;
  currentMemberId: string;
  /** Hide the item column when the list is already scoped to one item. */
  hideItem?: boolean;
  /** The household's zone, so "Today" means the same day on the server and in the browser. */
  timeZone?: string;
  /**
   * Each date's whole total and count (from the server). Without it a day header adds up only the
   * rows passed in, which is wrong for a short teaser list or a day split across pages.
   */
  dayTotals?: Record<string, { total: number; count: number }>;
  className?: string;
};

export function ExpenseList({
  expenses,
  items,
  members,
  labelSuggestions,
  currency,
  currentMemberId,
  hideItem,
  timeZone,
  dayTotals,
  className,
}: Props) {
  const [editing, setEditing] = useState<ListExpense | null>(null);

  // Group by date, preserving the incoming (date desc) order.
  const groups: { date: string; rows: ListExpense[]; total: number }[] = [];
  for (const e of expenses) {
    const g = groups[groups.length - 1];
    if (g && g.date === e.date) {
      g.rows.push(e);
      g.total += e.amountMinor;
    } else {
      groups.push({ date: e.date, rows: [e], total: e.amountMinor });
    }
  }

  return (
    <>
      <div className={cn("flex flex-col gap-5", className)}>
        {groups.map((g) => (
          <section key={g.date}>
            <header className="flex items-baseline justify-between px-1 pb-1.5 text-xs text-muted-foreground">
              {/* A heading per day, so a long list can be walked by date with a screen reader. */}
              <h3 id={`day-${g.date}`} className="font-medium">
                {relativeDay(g.date, undefined, timeZone)}
                {(dayTotals?.[g.date]?.count ?? 0) > g.rows.length ? (
                  <span className="font-normal"> · showing {g.rows.length} of {dayTotals![g.date].count}</span>
                ) : null}
              </h3>
              <Money minor={dayTotals?.[g.date]?.total ?? g.total} currency={currency} />
            </header>
            <ul aria-labelledby={`day-${g.date}`} className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              {g.rows.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(e)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:-outline-offset-2"
                  >
                    {hideItem ? (
                      <MemberAvatar name={e.paidBy.displayName} color={e.paidBy.color} />
                    ) : (
                      <ItemEmoji emoji={e.item.emoji} size="sm" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {e.label ?? (hideItem ? "Expense" : e.item.name)}
                        {e.note ? <span className="font-normal text-muted-foreground"> · {e.note}</span> : null}
                      </div>
                      {/* The item name gives way (with an ellipsis) before the payer does. */}
                      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden text-xs text-muted-foreground">
                        {!hideItem ? (
                          <>
                            {e.label ? <span className="min-w-0 truncate" title={e.item.name}>{e.item.name}</span> : null}
                            {e.label ? <span aria-hidden className="shrink-0">·</span> : null}
                          </>
                        ) : null}
                        <span className="inline-flex max-w-[60%] shrink-0 items-center gap-1">
                          {!hideItem ? (
                            <MemberAvatar name={e.paidBy.displayName} color={e.paidBy.color} size="xs" />
                          ) : null}
                          <span className="truncate">{e.paidBy.id === currentMemberId ? "You" : e.paidBy.displayName}</span>
                        </span>
                        {e.participants?.length ? (
                          <>
                            <span aria-hidden className="shrink-0">·</span>
                            <span className="inline-flex shrink-0 items-center gap-1">
                              <span className="flex -space-x-1">
                                {e.participants.slice(0, 4).map((p) => (
                                  <MemberAvatar
                                    key={p.memberId}
                                    name={p.displayName}
                                    color={p.color}
                                    size="xs"
                                    className="ring-1 ring-card"
                                  />
                                ))}
                              </span>
                              <span>for {e.participants.length}</span>
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <Money minor={e.amountMinor} currency={currency} className="text-sm font-semibold" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <ExpenseSheet
        expense={
          editing
            ? { ...editing, participantMemberIds: (editing.participants ?? []).map((p) => p.memberId) }
            : null
        }
        onOpenChange={(open) => !open && setEditing(null)}
        items={items}
        members={members}
        labelSuggestions={labelSuggestions}
        currency={currency}
        timeZone={timeZone}
        currentMemberId={currentMemberId}
      />
    </>
  );
}
