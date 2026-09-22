import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { MatrixTable } from "@/ui/web/components/app/matrix-table";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { Badge } from "@/ui/web/components/ui/badge";
import { formatMonthLong } from "@/domain/dates";
import { formatMoney } from "@/domain/money";
import type { PeopleRange } from "@/application/dto";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

export const metadata: Metadata = { title: "People" };

const RANGES: PeopleRange[] = ["month", "year", "all"];

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const ctx = await requireMember();
  const { member } = ctx;
  const sp = await searchParams;
  const range: PeopleRange = RANGES.includes(sp.range as PeopleRange) ? (sp.range as PeopleRange) : "year";

  // Same read-model as GET /api/v1/people.
  const s = await app.summaries.people(ctx, range);
  const currency = s.currency;
  const rangeLabel = range === "month" ? formatMonthLong(s.month) : s.rangeLabel;
  const linkSuffix = range === "month" ? `&month=${s.month}` : "";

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
                aria-current={r === range ? "page" : undefined}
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
        {s.members.map((p) => {
          const isMe = p.memberId === member.id;
          return (
            <div key={p.memberId} className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <div className="flex items-center gap-3">
                <MemberAvatar name={p.displayName} color={p.color} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{isMe ? "You" : p.displayName}</span>
                    {p.role === "owner" ? <Badge variant="secondary" className="h-4 text-[10px]">Owner</Badge> : null}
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

      {s.total > 0 ? (
        <p className="px-1 text-sm text-muted-foreground">
          {rangeLabel}: <Money minor={s.total} currency={currency} className="font-medium text-foreground" /> across {s.activeMemberCount}{" "}
          member{s.activeMemberCount === 1 ? "" : "s"}
          {s.prorated
            ? ` — a full-period share is ${formatMoney(s.fairShare, currency)}; people who joined or left part-way owe a share proportional to their time here.`
            : ` → ${formatMoney(s.fairShare, currency)} each.`}
          {s.departedPaid > 0 ? ` Includes ${formatMoney(s.departedPaid, currency)} paid by people who have since left.` : ""}
        </p>
      ) : null}

      <SectionCard title="Who paid for what" description={`Per item, per person — ${rangeLabel.toLowerCase()}`}>
        <MatrixTable
          matrix={{
            cells: new Map(Object.entries(s.matrix.cells).map(([k, v]) => [k, new Map(Object.entries(v))])),
            itemTotals: new Map(Object.entries(s.matrix.itemTotals)),
            memberTotals: new Map(Object.entries(s.matrix.memberTotals)),
            grand: s.matrix.grand,
            max: s.matrix.max,
          }}
          items={s.matrix.items}
          members={s.matrix.members}
          currency={currency}
          currentMemberId={member.id}
          linkSuffix={linkSuffix}
        />
      </SectionCard>
    </div>
  );
}
