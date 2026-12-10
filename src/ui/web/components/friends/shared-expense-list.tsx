import Link from "next/link";
import { cn } from "cn";
import { ArrowLeftRightIcon } from "lucide-react";
import { formatDate } from "@wepaid/core/domain/dates";
import { formatMoney } from "@wepaid/core/domain/money";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { RelativeDay } from "@/ui/web/components/app/relative-day";
import { DeleteSettlementButton } from "@/ui/web/components/friends/delete-settlement";

type Expense = {
  id: string;
  paidByUserId: string;
  paidBy: { userId: string; name: string };
  amountMinor: number;
  currency: string;
  date: string;
  label: string | null;
  group: { id: string; name: string; emoji: string } | null;
  shares: { userId: string; shareMinor: number; name: string; color?: string }[];
};

type Settlement = {
  id: string;
  fromUserId: string;
  toUserId: string;
  from: { userId: string; name: string };
  to: { userId: string; name: string };
  amountMinor: number;
  currency: string;
  date: string;
};

/**
 * Expenses and settlements in one stream, newest first — a settlement only
 * makes sense next to the expenses it pays off.
 */
export function SharedActivityList({
  expenses,
  settlements,
  meId,
  showGroup = true,
  pairWith,
  hasMoreExpenses = false,
  hasMoreSettlements = false,
  olderHref,
}: {
  expenses: Expense[];
  settlements: Settlement[];
  meId: string;
  showGroup?: boolean;
  /**
   * The two lists are paged separately. When one was cut short, anything older
   * than its last row may still be missing from it, so rows past that point
   * are held back until the next page rather than shown out of order.
   */
  hasMoreExpenses?: boolean;
  hasMoreSettlements?: boolean;
  /** Where "Show older" goes when there is more history. */
  olderHref?: string;
  /**
   * On a per-person page, pass that person: amounts are then what moved
   * *between the two of you*, so the rows add up to the balance shown above
   * them. Without it, each row shows your overall position on that expense.
   */
  pairWith?: { userId: string; name: string };
}) {
  // Both lists arrive newest first, so each one's last row is the oldest date it fully covers.
  const cutoff = [hasMoreExpenses ? expenses.at(-1)?.date : undefined, hasMoreSettlements ? settlements.at(-1)?.date : undefined]
    .filter((d): d is string => !!d)
    .reduce((latest, d) => (d > latest ? d : latest), "");
  const rows = [
    ...expenses.map((e) => ({ kind: "expense" as const, date: e.date, key: `e-${e.id}`, expense: e })),
    ...settlements.map((s) => ({ kind: "settlement" as const, date: s.date, key: `s-${s.id}`, settlement: s })),
  ]
    .filter((row) => row.date >= cutoff)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const hasMore = hasMoreExpenses || hasMoreSettlements;

  if (rows.length === 0 && !hasMore) return <p className="py-6 text-center text-sm text-muted-foreground">Nothing shared yet.</p>;

  return (
    <>
      <ul className="divide-y">
        {rows.map((row) =>
          row.kind === "expense" ? (
            <ExpenseRow key={row.key} expense={row.expense} meId={meId} showGroup={showGroup} pairWith={pairWith} />
          ) : (
            <SettlementRow key={row.key} settlement={row.settlement} meId={meId} />
          ),
        )}
      </ul>
      {hasMore && olderHref ? (
        <div className="mt-2 flex justify-center border-t pt-3">
          <Link href={olderHref} scroll={false} className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
            Show older
          </Link>
        </div>
      ) : null}
    </>
  );
}

function ExpenseRow({
  expense: e,
  meId,
  showGroup,
  pairWith,
}: {
  expense: Expense;
  meId: string;
  showGroup: boolean;
  pairWith?: { userId: string; name: string };
}) {
  const iPaid = e.paidByUserId === meId;
  const shareOf = (userId: string) => e.shares.find((s) => s.userId === userId)?.shareMinor ?? 0;
  const myShare = shareOf(meId);

  /**
   * Between two people only their own shares move: if a third person paid, this
   * expense changes nothing between us however large it was.
   */
  const delta = pairWith
    ? iPaid
      ? shareOf(pairWith.userId)
      : e.paidByUserId === pairWith.userId
        ? -myShare
        : 0
    : iPaid
      ? e.amountMinor - myShare
      : -myShare;

  const caption = delta > 0 ? "you lent" : delta < 0 ? "you borrowed" : pairWith ? "nothing between you" : "not you";

  return (
    <li>
      <Link href={`/friends/expenses/${e.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-muted/60">
        <div className="w-10 shrink-0 text-center">
          <div className="text-xs text-muted-foreground"><RelativeDay date={e.date} /></div>
        </div>
        {/* Text wraps instead of truncating: at 360px an ellipsis used to eat the bill total. */}
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-sm font-medium break-words">{e.label || "Shared expense"}</div>
          {showGroup && e.group ? (
            <div className="truncate text-xs text-muted-foreground">
              {e.group.emoji} {e.group.name}
            </div>
          ) : null}
          <div className="flex min-w-0 text-xs text-muted-foreground">
            <span className="truncate">{iPaid ? "You" : e.paidBy.name}</span>
            {/* One piece, so its spaces survive the flex row; only the name gives way to a long one. */}
            <span className="shrink-0 whitespace-pre">
              {" paid "}
              <span className="tnum">{formatMoney(e.amountMinor, e.currency)}</span>
              {` · ${e.shares.length} people`}
            </span>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div
            className={cn("tnum text-sm font-semibold whitespace-nowrap", delta > 0 ? "text-positive" : delta < 0 ? "text-negative" : undefined)}
          >
            {delta === 0 ? "—" : formatMoney(Math.abs(delta), e.currency)}
          </div>
          <div className="max-w-24 text-xs text-muted-foreground">{caption}</div>
        </div>
      </Link>
    </li>
  );
}

/** A recorded payment. Either party can undo it from here. */
function SettlementRow({ settlement: s, meId }: { settlement: Settlement; meId: string }) {
  const iPaid = s.fromUserId === meId;
  const amount = formatMoney(s.amountMinor, s.currency);
  const who = iPaid ? `You paid ${s.to.name}` : `${s.from.name} paid you`;
  return (
    <li className="flex items-center gap-3 py-3">
      <div className="w-12 shrink-0 text-center text-xs text-muted-foreground"><RelativeDay date={s.date} /></div>
      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <ArrowLeftRightIcon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Settled up</div>
        <div className="text-xs break-words text-muted-foreground">{who}</div>
      </div>
      <div className="tnum shrink-0 text-sm font-medium whitespace-nowrap text-muted-foreground">{amount}</div>
      <DeleteSettlementButton id={s.id} summary={`${who} ${amount} on ${formatDate(s.date)}`} />
    </li>
  );
}

/** Who took what, on one expense. `colors` (by user id) overrides each person's identity colour. */
export function ShareBreakdown({ expense, meId, colors = {} }: { expense: Expense; meId: string; colors?: Record<string, string> }) {
  return (
    <ul className="flex flex-col divide-y">
      {expense.shares.map((s) => {
        const paid = s.userId === expense.paidByUserId;
        return (
          <li key={s.userId} className="flex items-center gap-2.5 py-2">
            <MemberAvatar name={s.name} color={colors[s.userId] ?? s.color ?? "#8a8a8a"} size="xs" />
            <span className="min-w-0 flex-1 truncate text-sm">
              {s.userId === meId ? "You" : s.name}
              {paid ? <span className="ml-1.5 text-xs text-muted-foreground">{" "}paid the bill</span> : null}
            </span>
            <span className="tnum shrink-0 text-sm font-medium whitespace-nowrap">{formatMoney(s.shareMinor, expense.currency)}</span>
          </li>
        );
      })}
    </ul>
  );
}
