import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { MatrixTable } from "@/components/app/matrix-table";
import { MemberAvatar } from "@/components/app/member-avatar";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { SectionCard } from "@/components/app/section-card";
import { Badge } from "@/components/ui/badge";
import { currentMonthKey, formatMonthLong, monthRange, startOfYearISO, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getActiveMembers, getAllMembers, getExpenseRows, getItems } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { firstPaidDates, itemMemberMatrix, memberTotals, presenceOf, type DateRange } from "@/lib/stats";

export const metadata: Metadata = { title: "People" };

const RANGES = ["month", "year", "all"] as const;
type Range = (typeof RANGES)[number];

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { householdId, household, member } = await requireMember();
  const currency = household.currency;
  const sp = await searchParams;
  const range: Range = RANGES.includes(sp.range as Range) ? (sp.range as Range) : "year";

  const thisMonth = currentMonthKey();
  const dateRange: DateRange =
    range === "month" ? monthRange(thisMonth) : range === "year" ? { from: startOfYearISO(), to: todayISO() } : { to: todayISO() };
  const rangeLabel = range === "month" ? formatMonthLong(thisMonth) : range === "year" ? `${new Date().getFullYear()} so far` : "All time";
  const linkSuffix = range === "month" ? `&month=${thisMonth}` : "";

  const [members, allMembers, items, rows] = await Promise.all([
    getActiveMembers(householdId),
    getAllMembers(householdId),
    getItems(householdId, { includeArchived: true }),
    getExpenseRows(householdId),
  ]);

  const presenceCtx = { householdCreatedAt: household.createdAt, firstPaid: firstPaidDates(rows) };
  const totals = memberTotals(rows, members.map((m) => presenceOf(m, presenceCtx)), dateRange);
  const matrix = itemMemberMatrix(rows, dateRange);
  const memberById = new Map(allMembers.map((m) => [m.id, m]));
  // Departed members still show as a column if they paid for anything in this period.
  const columns = [
    ...members,
    ...allMembers.filter((m) => m.leftAt && (matrix.memberTotals.get(m.id) ?? 0) > 0),
  ];
  const departedPaid = allMembers
    .filter((m) => m.leftAt)
    .reduce((s, m) => s + (matrix.memberTotals.get(m.id) ?? 0), 0);

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader
        title="People"
        description="Who has paid in, against their share of everything the household spent."
        actions={
          <div className="inline-flex rounded-lg bg-muted p-0.5 text-sm">
            {RANGES.map((r) => (
              <Link
                key={r}
                href={r === "year" ? "/people" : `/people?range=${r}`}
                className={cn(
                  "rounded-md px-3 py-1 font-medium transition-colors",
                  r === range ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r === "month" ? "This month" : r === "year" ? "This year" : "All time"}
              </Link>
            ))}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {totals.members.map((p) => {
          const m = memberById.get(p.memberId)!;
          const isMe = m.id === member.id;
          return (
            <div key={p.memberId} className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <div className="flex items-center gap-3">
                <MemberAvatar name={m.displayName} color={m.color} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{isMe ? "You" : m.displayName}</span>
                    {m.role === "owner" ? <Badge variant="secondary" className="h-4 text-[10px]">Owner</Badge> : null}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {Math.round(p.share * 100)}% of {rangeLabel.toLowerCase()}
                    {p.presence < 1 ? ` · here ${Math.max(1, Math.round(p.presence * 100))}% of it` : ""}
                  </div>
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Paid</div>
                <div className="text-2xl font-semibold tracking-tight">{formatMoney(p.paid, currency)}</div>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-sm">
                <span className="text-muted-foreground">
                  Share <Money minor={p.fairShare} currency={currency} className="font-medium text-foreground" />
                </span>
                <span className="font-medium">
                  <Money minor={p.delta} currency={currency} signed tone /> {p.delta === 0 ? "even" : p.delta > 0 ? "ahead" : "behind"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {totals.total > 0 ? (
        <p className="px-1 text-sm text-muted-foreground">
          {rangeLabel}: <Money minor={totals.total} currency={currency} className="font-medium text-foreground" /> across{" "}
          {members.length} member{members.length === 1 ? "" : "s"}
          {totals.prorated
            ? ` — a full-period share is ${formatMoney(totals.fairShare, currency)}; people who joined or left part-way owe a share proportional to their time here.`
            : ` → ${formatMoney(totals.fairShare, currency)} each.`}
          {departedPaid > 0 ? ` Includes ${formatMoney(departedPaid, currency)} paid by people who have since left.` : ""}
        </p>
      ) : null}

      <SectionCard title="Who paid for what" description={`Per item, per person — ${rangeLabel.toLowerCase()}`}>
        <MatrixTable
          matrix={matrix}
          items={items}
          members={columns}
          currency={currency}
          currentMemberId={member.id}
          linkSuffix={linkSuffix}
        />
      </SectionCard>
    </div>
  );
}
