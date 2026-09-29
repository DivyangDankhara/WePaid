import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { MatrixTable } from "@/ui/web/components/app/matrix-table";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { Badge } from "@/ui/web/components/ui/badge";
import { formatDate, formatMonthLong } from "@wepaid/core/domain/dates";
import { formatMoney, minorUnitsFor } from "@wepaid/core/domain/money";
import type { MemberSummary, PeopleRange } from "@wepaid/core/application/dto";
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
  const money = (minor: number) => formatMoney(minor, currency, { round: true });
  const monthLong = formatMonthLong(s.month); // "September 2026"
  const rangeLabel = range === "month" ? monthLong : s.rangeLabel; // "September 2026" · "2026 so far" · "All time"
  const spendOf = range === "month" ? `${monthLong.split(" ")[0]}'s spend` : range === "year" ? "this year's spend" : "all spend";
  const periodOf = range === "month" ? "the month" : range === "year" ? "the year so far" : "the time shown";
  const linkSuffix = range === "month" ? `&month=${s.month}` : "";

  // One order everywhere: you first, then everyone else in the order they joined.
  const meFirst = <T extends { memberId?: string; id?: string }>(list: T[]) => [
    ...list.filter((x) => (x.memberId ?? x.id) === member.id),
    ...list.filter((x) => (x.memberId ?? x.id) !== member.id),
  ];
  const current = meFirst(s.members.filter((p) => !p.former));
  const former = s.members.filter((p) => p.former);
  const isEven = (delta: number) => Math.round(delta / 10 ** minorUnitsFor(currency)) === 0;

  const card = (p: MemberSummary) => {
    const isMe = p.memberId === member.id;
    const presence = Math.max(1, Math.round(p.presence * 100));
    const facts = [
      s.total ? `Paid ${Math.round(p.share * 100)}% of ${spendOf}` : null,
      p.former && p.leftOn ? `left ${formatDate(p.leftOn)}` : p.since ? `member since ${formatDate(p.since)}` : null,
      p.presence < 1 ? `counted for ${presence}% of ${periodOf}` : null,
    ].filter(Boolean);
    return (
      <div key={p.memberId} className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="flex items-center gap-3">
          <MemberAvatar name={p.displayName} color={p.color} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate font-medium">{isMe ? "You" : p.displayName}</span>
              {p.role === "owner" && !p.former ? (
                <Badge variant="secondary" className="h-5 text-xs">
                  Owner
                </Badge>
              ) : null}
            </div>
            {facts.length ? (
              <div className="text-xs text-muted-foreground">
                {facts.join(" · ").replace(/^./, (c) => c.toUpperCase())}
              </div>
            ) : null}
          </div>
        </div>
        {/* The number that matters: how far ahead of (or behind) their share they are. */}
        <div>
          <div className="text-xs text-muted-foreground">
            {isEven(p.delta) ? "Even with their share" : p.delta > 0 ? "Ahead of their share" : "Behind their share"}
          </div>
          <Money minor={p.delta} currency={currency} signed tone round className="text-2xl font-semibold tracking-tight" />
        </div>
        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Paid</dt>
            <dd className="font-medium">{money(p.paid)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Share</dt>
            <dd className="font-medium">{money(p.fairShare)}</dd>
          </div>
        </dl>
      </div>
    );
  };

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
                  "inline-flex items-center rounded-md px-3 py-1 font-medium transition-colors touch:min-h-11",
                  r === range ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r === "month" ? "This month" : r === "year" ? "This year" : "All time"}
              </Link>
            ))}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{current.map(card)}</div>

      {former.length ? (
        <section aria-labelledby="former-title" className="flex flex-col gap-3">
          <div className="px-1">
            <h2 id="former-title" className="text-base font-medium">
              Former members
            </h2>
            <p className="text-sm text-muted-foreground">
              They keep their share of what was spent while they were here, so it never moves onto anyone else.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{former.map(card)}</div>
        </section>
      ) : null}

      {s.total > 0 ? (
        <p className="px-1 text-sm text-muted-foreground">
          {rangeLabel}: <Money minor={s.total} currency={currency} round className="font-medium text-foreground" /> across{" "}
          {s.activeMemberCount} member{s.activeMemberCount === 1 ? "" : "s"}
          {former.length ? ` and ${former.length} former member${former.length === 1 ? "" : "s"}` : ""}
          {s.prorated
            ? ` — about ${money(s.fairShare)} each on average. Every expense is split between the people it was for, so nobody owes a share of something they were not part of or were not here for.`
            : ` — about ${money(s.fairShare)} each.`}
          {s.departedPaid > 0 ? ` Includes ${money(s.departedPaid)} paid by people who have since left.` : ""}
        </p>
      ) : null}

      <SectionCard title="Who paid for what" description={`Per item, per person — ${rangeLabel}`}>
        <MatrixTable
          matrix={{
            cells: new Map(Object.entries(s.matrix.cells).map(([k, v]) => [k, new Map(Object.entries(v))])),
            itemTotals: new Map(Object.entries(s.matrix.itemTotals)),
            memberTotals: new Map(Object.entries(s.matrix.memberTotals)),
            grand: s.matrix.grand,
            max: s.matrix.max,
          }}
          items={s.matrix.items}
          members={meFirst(s.matrix.members)}
          currency={currency}
          currentMemberId={member.id}
          linkSuffix={linkSuffix}
        />
      </SectionCard>
    </div>
  );
}
