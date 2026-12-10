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
import { formatMoney } from "@wepaid/core/domain/money";
import { wholePercents } from "@wepaid/core/domain/stats";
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
  // Cells open the expenses they add up: the same month, the same year, or everything.
  const linkSuffix = range === "month" ? `&month=${s.month}` : range === "year" ? `&year=${s.month.slice(0, 4)}` : "";

  // One order everywhere: you first, then everyone else in the order they joined.
  const meFirst = <T extends { memberId?: string; id?: string }>(list: T[]) => [
    ...list.filter((x) => (x.memberId ?? x.id) === member.id),
    ...list.filter((x) => (x.memberId ?? x.id) !== member.id),
  ];
  // Household spending is not split, so a person is what they paid. Someone who has left is listed
  // only when they paid something in the range.
  const current = meFirst(s.members.filter((p) => !p.former));
  const former = s.members.filter((p) => p.former && p.paid > 0);

  // Percentages that add up to 100 across everyone shown (rounded one by one they made 99%).
  const shown = [...current, ...former];
  const percents = new Map(wholePercents(shown.map((p) => p.paid)).map((pct, i) => [shown[i].memberId, pct]));

  const card = (p: MemberSummary) => {
    const pct = percents.get(p.memberId) ?? 0;
    const isMe = p.memberId === member.id;
    const facts = [p.former && p.leftOn ? `left ${formatDate(p.leftOn)}` : p.since ? `member since ${formatDate(p.since)}` : null].filter(Boolean);
    return (
      <li key={p.memberId} className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="flex items-center gap-3">
          <MemberAvatar name={p.displayName} color={p.color} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="truncate font-medium">{isMe ? "You" : p.displayName}</h3>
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
        <div>
          <div className="text-xs text-muted-foreground">Paid · {rangeLabel}</div>
          <Money minor={p.paid} currency={currency} round className="text-2xl font-semibold tracking-tight" />
        </div>
        {/* Their part of the household's spend: one hue, the number readable without the bar. */}
        <div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
            <div data-slot="bar-fill" className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1.5 text-xs text-muted-foreground">
            {s.total ? `${pct}% of ${spendOf}` : "Nothing spent yet"}
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader
        title="People"
        description="What each person has paid for the household."
        actions={
          <nav aria-label="Period" className="inline-flex max-w-full flex-wrap rounded-lg bg-muted p-0.5 text-sm">
            {RANGES.map((r) => (
              <Link
                key={r}
                href={r === "year" ? "/people" : `/people?range=${r}`}
                aria-current={r === range ? "page" : undefined}
                className={cn(
                  "inline-flex items-center rounded-md px-3 py-1 font-medium transition-colors touch:min-h-11",
                  r === range ? "bg-background text-foreground shadow-sm ring-1 ring-input" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r === "month" ? "This month" : r === "year" ? "This year" : "All time"}
              </Link>
            ))}
          </nav>
        }
      />

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{current.map(card)}</ul>

      {former.length ? (
        <section aria-labelledby="former-title" className="flex flex-col gap-3">
          <div>
            <h2 id="former-title" className="text-base font-medium">
              Former members
            </h2>
            <p className="text-sm text-muted-foreground">What they paid while they were part of the household.</p>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{former.map(card)}</ul>
        </section>
      ) : null}

      {s.total > 0 ? (
        <p className="text-sm text-muted-foreground">
          {rangeLabel}: <Money minor={s.total} currency={currency} round className="font-medium text-foreground" /> spent by the
          household.
          {s.departedPaid > 0 ? ` Includes ${money(s.departedPaid)} paid by people who have since left.` : ""}
        </p>
      ) : null}

      <SectionCard title="Who paid for what" description={`Per item, per person — ${rangeLabel}`}>
        <MatrixTable
          round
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
