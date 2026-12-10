import { minorUnitsFor } from "@wepaid/core/domain/money";
import type { MemberContext } from "@wepaid/core/application/context";
import { badRequest, notFound } from "@wepaid/core/application/errors";
import type { Repositories } from "@wepaid/core/application/ports/repositories";
import { ledgerHousehold, ledgerTimeZone, type PersonalContext } from "@wepaid/core/application/use-cases/personal";
import {
  budgetStatus,
  categorySpend,
  type BudgetStatus,
} from "@wepaid/core/domain/budget";
import { EARLIEST_ENTRY_DATE } from "@wepaid/core/domain/constants";
import {
  currentMonthKey,
  isValidMonthKey,
  monthRange,
  shiftMonthKey,
  startOfYearISO,
  todayISO,
} from "@wepaid/core/domain/dates";
import type { Item, Member, MemberPeriod } from "@wepaid/core/domain/entities";
import {
  costOfOwnership,
  filterRange,
  firstPaidDates,
  itemMemberMatrix,
  itemTotals,
  labelBreakdown,
  memberTotals,
  monthlySeries,
  presenceFromPeriods,
  presenceOf,
  rankItems,
  sumMinor,
  type DateRange,
  type ExpenseRow,
  type LabelTotal,
  type MemberPresence,
  type MonthPoint,
  type Ownership,
} from "@wepaid/core/domain/stats";

/**
 * Read-model summaries. Everything here is derived from the pure functions in
 * src/lib/stats.ts and src/lib/budget.ts over slim expense rows, so the web
 * dashboards and the mobile API return exactly the same numbers.
 */

/**
 * `?month=YYYY-MM`, or the current month when absent. Anything else — "2026-13",
 * "2026-9", "garbage", a year before 2000 or more than a year ahead — is a 400,
 * never a silent fallback or a nonsense month.
 */
export function resolveMonth(month?: string, now = new Date(), timeZone?: string): string {
  if (month === undefined || month === "") return currentMonthKey(now, timeZone);
  const latest = `${Number(todayISO(now, timeZone).slice(0, 4)) + 1}-12`;
  if (!isValidMonthKey(month) || month < EARLIEST_ENTRY_DATE.slice(0, 7) || month > latest) {
    throw badRequest("month must be a real month as YYYY-MM, e.g. 2026-09", { month: ["Use YYYY-MM, e.g. 2026-09"] });
  }
  return month;
}

/** Jan 1 of the month's year to the month's last day — the same "year" everywhere. */
const yearToMonth = (month: string): DateRange => ({ from: `${month.slice(0, 4)}-01-01`, to: monthRange(month).to });

export type MemberSummary = {
  memberId: string;
  displayName: string;
  color: string;
  role: "owner" | "member";
  /** Has left the household. Listed only when they paid or owed something in the range. */
  former: boolean;
  /** "Member since": the start of their first membership period (YYYY-MM-DD), when known. */
  since: string | null;
  /** When a former member left (end of their last period, YYYY-MM-DD). */
  leftOn: string | null;
  paid: number;
  fairShare: number;
  delta: number;
  share: number;
  presence: number;
};

export type PeopleTotals = {
  total: number;
  fairShare: number;
  prorated: boolean;
  members: MemberSummary[];
};

export type DashboardSummary = {
  currency: string;
  month: string;
  today: string;
  monthTotal: number;
  lastMonth: string;
  lastMonthTotal: number;
  /** Frozen for /api/v1: this month (so far, if it is the current one) against the whole of last month. */
  monthDeltaPct: number | null;
  /**
   * Last month up to the same day of the month, when `month` is still in progress (clamped to last
   * month's length); otherwise the whole of last month. A fair base for "so far" comparisons.
   */
  lastMonthToDateTotal: number;
  /** This month against `lastMonthToDateTotal`, so the 8th is compared with the 8th, not with a whole month. */
  monthToDateDeltaPct: number | null;
  yearTotal: number;
  allTimeTotal: number;
  expenseCount: number;
  itemCount: number;
  topItems: {
    itemId: string;
    name: string;
    emoji: string;
    total: number;
    count: number;
    share: number;
  }[];
  /** The items `topItems` leaves out (it lists 6), so the list can still add up to the month's total. */
  otherItems: { count: number; total: number };
  people: PeopleTotals;
  series: MonthPoint[];
};

/**
 * Fair share over **everyone who was ever a member** (`listAll`), so a leaver
 * keeps their share of what happened while they were here instead of it moving
 * onto the people who stayed. Active members are always listed; former members
 * only when they paid or owed something in the range — so the listed deltas
 * always sum to zero. Order is stable (join order, active first), never by
 * amount, so a person stays in the same place across ranges.
 */
/**
 * Who was in the household when: from membership periods, or — for a member
 * with none recorded (created outside the use cases) — the legacy
 * joined/left heuristic.
 */
function presences(
  allMembers: Member[],
  periods: MemberPeriod[],
  rows: ExpenseRow[],
  householdCreatedAt: Date,
): MemberPresence[] {
  const byMember = new Map<string, MemberPeriod[]>();
  for (const p of periods) byMember.set(p.memberId, [...(byMember.get(p.memberId) ?? []), p]);
  const fromPeriods = new Map(
    presenceFromPeriods(
      allMembers.filter((m) => byMember.has(m.id)).map((m) => ({ id: m.id, periods: byMember.get(m.id)! })),
    ).map((p) => [p.id, p]),
  );
  const legacy = { householdCreatedAt, firstPaid: firstPaidDates(rows) };
  return allMembers.map((m) => fromPeriods.get(m.id) ?? presenceOf(m, legacy));
}

function peopleTotals(
  rows: ExpenseRow[],
  allMembers: Member[],
  periods: MemberPeriod[],
  householdCreatedAt: Date,
  range?: DateRange,
): PeopleTotals {
  const t = memberTotals(
    rows,
    presences(allMembers, periods, rows, householdCreatedAt),
    range,
  );
  const firstStart = new Map<string, string>();
  const lastEnd = new Map<string, string | null>();
  for (const p of periods) {
    if (!firstStart.has(p.memberId) || p.startDate < firstStart.get(p.memberId)!) firstStart.set(p.memberId, p.startDate);
    const end = lastEnd.get(p.memberId);
    if (end === undefined || (end !== null && (p.endDate === null || p.endDate > end))) lastEnd.set(p.memberId, p.endDate);
  }
  const byId = new Map(t.members.map((p) => [p.memberId, p]));
  // In the order people joined as the household sees it ("member since"), not the order their
  // accounts were added: a founder backfilled to 1 January comes before someone who joined in August.
  const since = (m: Member) => firstStart.get(m.id) ?? m.joinedAt.toISOString().slice(0, 10);
  const byJoin = (a: Member, b: Member) => since(a).localeCompare(since(b)) || a.joinedAt.getTime() - b.joinedAt.getTime();
  const ordered = [...allMembers.filter((m) => !m.leftAt).sort(byJoin), ...allMembers.filter((m) => m.leftAt).sort(byJoin)];
  return {
    total: t.total,
    fairShare: t.fairShare,
    prorated: t.prorated,
    members: ordered.flatMap((m) => {
      const p = byId.get(m.id)!;
      const former = m.leftAt !== null;
      if (former && p.paid === 0 && p.fairShare === 0) return [];
      return [
        {
          ...p,
          displayName: m.displayName,
          color: m.color,
          role: m.role,
          former,
          since: firstStart.get(m.id) ?? null,
          leftOn: former ? (lastEnd.get(m.id) ?? null) : null,
        },
      ];
    }),
  };
}

export type ItemsOverview = {
  currency: string;
  maxYearTotal: number;
  items: { item: Item; yearTotal: number; allTimeTotal: number; lastDate: string | null }[];
};

export type ItemSummary = {
  item: Item;
  currency: string;
  month: string;
  monthTotal: number;
  yearTotal: number;
  allTimeTotal: number;
  expenseCount: number;
  ownership: Ownership;
  series: MonthPoint[];
  labels: LabelTotal[];
  payers: {
    memberId: string;
    displayName: string;
    color: string;
    paid: number;
    share: number;
  }[];
};
export type PeopleRange = "month" | "year" | "all";
export type PeopleSummary = PeopleTotals & {
  currency: string;
  range: PeopleRange;
  rangeLabel: string;
  month: string;
  activeMemberCount: number;
  departedPaid: number;
  matrix: {
    items: { id: string; name: string; emoji: string }[];
    members: { id: string; displayName: string; color: string }[];
    cells: Record<string, Record<string, number>>;
    itemTotals: Record<string, number>;
    memberTotals: Record<string, number>;
    grand: number;
    max: number;
  };
};
export type PersonalSummary = {
  currency: string;
  month: string;
  today: string;
  monthTotal: number;
  lastMonth: string;
  lastMonthTotal: number;
  allTimeCount: number;
  overall: BudgetStatus;
  categories: {
    id: string;
    name: string;
    emoji: string;
    isArchived: boolean;
    monthlyBudgetMinor: number | null;
    spent: number;
    count: number;
    status: BudgetStatus | null;
  }[];
  series: MonthPoint[];
  /**
   * What this user paid into households this month — including one they have
   * since left — in `householdCurrency` (0 when there is nothing to report).
   */
  paidForHousehold: number;
  householdCurrency: string | null;
  /** The household those figures are for, and whether you have left it (it is then the last one you were in). */
  householdName: string | null;
  householdLeft: boolean;
  /** The zone "today" follows: the current household's, else the last one's, else the default. */
  timeZone: string;
};

export function createSummaryUseCases(repos: Repositories) {
  return { dashboard, item, items, people, personal };

  async function dashboard(
    ctx: MemberContext,
    monthKey?: string,
  ): Promise<DashboardSummary> {
    // One clock read per request: "today", the month and the year can't straddle midnight.
    const now = new Date();
    const zone = ctx.household.timeZone;
    const month = resolveMonth(monthKey, now, zone);
    const today = todayISO(now, zone);
    // Only the 12 months the chart draws (which include 1 January and last month); all-time figures
    // are summed in the database. Loading every expense ever made a busy household slower each month.
    const window = { from: monthRange(shiftMonthKey(month, -11)).from, to: monthRange(month).to };
    const [allMembers, periods, items, rows, everything] = await Promise.all([
      repos.members.listAll(ctx.householdId),
      repos.members.listPeriods(ctx.householdId),
      repos.items.list(ctx.householdId, { includeArchived: true }),
      repos.expenses.rows(ctx.householdId, window),
      repos.expenses.aggregate(ctx.householdId),
    ]);
    const lastMonth = shiftMonthKey(month, -1);
    const range = monthRange(month);
    const monthTotal = sumMinor(filterRange(rows, range));
    const lastMonthTotal = sumMinor(filterRange(rows, monthRange(lastMonth)));
    const lastMonthToDateTotal = sumMinor(filterRange(rows, sameDaysOf(lastMonth, month, today)));
    const yearTotal = sumMinor(filterRange(rows, yearToMonth(month)));
    const itemById = new Map(items.map((i) => [i.id, i]));
    const ranked = rankItems(itemTotals(rows, range));
    return {
      currency: ctx.household.currency,
      month,
      today,
      monthTotal,
      lastMonth,
      lastMonthTotal,
      monthDeltaPct:
        lastMonthTotal > 0
          ? Math.round(((monthTotal - lastMonthTotal) / lastMonthTotal) * 100)
          : null,
      lastMonthToDateTotal,
      monthToDateDeltaPct: lastMonthToDateTotal > 0 ? Math.round(((monthTotal - lastMonthToDateTotal) / lastMonthToDateTotal) * 100) : null,
      yearTotal,
      allTimeTotal: everything.total,
      expenseCount: everything.count,
      itemCount: items.length,
      topItems: ranked
        .slice(0, 6)
        .map((r) => {
          const it = itemById.get(r.itemId);
          return {
            itemId: r.itemId,
            name: it?.name ?? "Unknown item",
            emoji: it?.emoji ?? "📦",
            total: r.total,
            count: r.count,
            share: r.share,
          };
        }),
      otherItems: { count: Math.max(0, ranked.length - 6), total: ranked.slice(6).reduce((sum, r) => sum + r.total, 0) },
      people: peopleTotals(rows, allMembers, periods, ctx.household.createdAt, range),
      series: monthlySeries(rows, 12, month),
    };
  }

  /** Every item with this-year / all-time totals, for the Items screen. */
  async function items(ctx: MemberContext): Promise<ItemsOverview> {
    const now = new Date();
    const zone = ctx.household.timeZone;
    // Summed in the database: the Items screen needs totals, not rows.
    const [list, year, all] = await Promise.all([
      repos.items.list(ctx.householdId, { includeArchived: true }),
      repos.expenses.itemTotals(ctx.householdId, { from: startOfYearISO(now, zone), to: `${todayISO(now, zone).slice(0, 4)}-12-31` }),
      repos.expenses.itemTotals(ctx.householdId),
    ]);
    const overview = list.map((item) => ({
      item,
      yearTotal: year.get(item.id)?.total ?? 0,
      allTimeTotal: all.get(item.id)?.total ?? 0,
      lastDate: all.get(item.id)?.lastDate ?? null,
    }));
    return { currency: ctx.household.currency, maxYearTotal: Math.max(0, ...overview.map((i) => i.yearTotal)), items: overview };
  }

  async function item(
    ctx: MemberContext,
    itemId: string,
    monthKey?: string,
  ): Promise<ItemSummary> {
    const item = await repos.items.findById(itemId, ctx.householdId);
    if (!item) throw notFound("Item");
    // One clock read per request: "today", the month and the year can't straddle midnight.
    const now = new Date();
    const zone = ctx.household.timeZone;
    const month = resolveMonth(monthKey, now, zone);
    const today = todayISO(now, zone);
    // Only this item's rows (uses the expenses_item_date index), never the whole household's history.
    const [allMembers, rows] = await Promise.all([
      repos.members.listAll(ctx.householdId),
      repos.households.itemExpenseRows(ctx.householdId, itemId),
    ]);
    const byId = new Map(allMembers.map((m) => [m.id, m]));
    const payers = memberTotals(
      rows,
      allMembers.map((m) => m.id),
    )
      .members.filter((p) => p.paid > 0)
      .map((p) => {
        const m = byId.get(p.memberId)!;
        return {
          memberId: p.memberId,
          displayName: m.displayName,
          color: m.color,
          paid: p.paid,
          share: p.share,
        };
      });
    return {
      item,
      currency: ctx.household.currency,
      month,
      monthTotal: sumMinor(filterRange(rows, monthRange(month))),
      yearTotal: sumMinor(filterRange(rows, yearToMonth(month))),
      allTimeTotal: sumMinor(rows),
      expenseCount: rows.length,
      ownership: costOfOwnership(item, rows, today),
      series: monthlySeries(rows, 12, month),
      labels: labelBreakdown(rows),
      payers,
    };
  }

  async function people(
    ctx: MemberContext,
    rangeKey: PeopleRange = "year",
  ): Promise<PeopleSummary> {
    const now = new Date();
    const zone = ctx.household.timeZone;
    const month = currentMonthKey(now, zone);
    const today = todayISO(now, zone);
    const range: DateRange =
      rangeKey === "month"
        ? monthRange(month)
        : rangeKey === "year"
          ? // Open to the end of the year, like Home: an expense dated tomorrow counts everywhere or nowhere.
            { from: startOfYearISO(now, zone), to: `${today.slice(0, 4)}-12-31` }
          : {};
    const [allMembers, periods, items, rows] = await Promise.all([
      repos.members.listAll(ctx.householdId),
      repos.members.listPeriods(ctx.householdId),
      repos.items.list(ctx.householdId, { includeArchived: true }),
      repos.expenses.rows(ctx.householdId, range), // only the range shown
    ]);
    const members = allMembers.filter((m) => !m.leftAt);
    const totals = peopleTotals(rows, allMembers, periods, ctx.household.createdAt, range);
    const matrix = itemMemberMatrix(rows, range);
    const columns = [
      ...members,
      ...allMembers.filter(
        (m) => m.leftAt && (matrix.memberTotals.get(m.id) ?? 0) > 0,
      ),
    ];
    const departedPaid = allMembers
      .filter((m) => m.leftAt)
      .reduce((s, m) => s + (matrix.memberTotals.get(m.id) ?? 0), 0);
    const toRecord = (m: Map<string, number>) => Object.fromEntries(m);
    return {
      ...totals,
      currency: ctx.household.currency,
      range: rangeKey,
      rangeLabel:
        rangeKey === "month"
          ? month
          : rangeKey === "year"
            ? `${today.slice(0, 4)} so far`
            : "All time",
      month,
      activeMemberCount: members.length,
      departedPaid,
      matrix: {
        items: items.map((i) => ({ id: i.id, name: i.name, emoji: i.emoji })),
        members: columns.map((m) => ({
          id: m.id,
          displayName: m.displayName,
          color: m.color,
        })),
        cells: Object.fromEntries(
          [...matrix.cells.entries()].map(([itemId, row]) => [
            itemId,
            toRecord(row),
          ]),
        ),
        itemTotals: toRecord(matrix.itemTotals),
        memberTotals: toRecord(matrix.memberTotals),
        grand: matrix.grand,
        max: matrix.max,
      },
    };
  }

  async function personal(
    ctx: PersonalContext,
    monthKey?: string,
  ): Promise<PersonalSummary> {
    // One clock read per request: "today", the month and the year can't straddle midnight.
    // Every membership, not just the active one: leaving must not erase what
    // you paid in the months you were there. Summed in one currency — the
    // current household's, else the most recent one's. That household's zone
    // also decides "today" (the default zone when you have never had one).
    const memberships = await repos.members.listByUser(ctx.userId);
    const current = ledgerHousehold(memberships);
    const now = new Date();
    const zone = ledgerTimeZone(memberships, ctx.profile.timeZone);
    const month = resolveMonth(monthKey, now, zone);
    const today = todayISO(now, zone);
    const range = monthRange(month);
    const householdCurrency = current?.household.currency ?? null;
    const [categories, rows, paidInHouseholds] = await Promise.all([
      repos.personal.listCategories(ctx.userId, { includeArchived: true }),
      repos.personal.rows(ctx.userId),
      Promise.all(
        memberships
          .filter((m) => m.household.currency === householdCurrency)
          .map((m) => repos.expenses.aggregate(m.householdId, { memberId: m.id, month })),
      ),
    ]);
    const monthTotal = sumMinor(filterRange(rows, range));
    return {
      currency: ctx.profile.currency,
      month,
      today,
      monthTotal,
      lastMonth: shiftMonthKey(month, -1),
      lastMonthTotal: sumMinor(
        filterRange(rows, monthRange(shiftMonthKey(month, -1))),
      ),
      allTimeCount: rows.length,
      // The per-day figure is rounded to whole units of the ledger's currency (¥1, not ¥100).
      overall: budgetStatus(ctx.profile.monthlyBudgetMinor, monthTotal, month, today, 10 ** minorUnitsFor(ctx.profile.currency)),
      categories: categorySpend(rows, categories, month, today, 10 ** minorUnitsFor(ctx.profile.currency)).map(
        ({ category, spent, count, status }) => ({
          id: category.id,
          name: category.name,
          emoji: category.emoji,
          isArchived: category.isArchived,
          monthlyBudgetMinor: category.monthlyBudgetMinor,
          spent,
          count,
          status,
        }),
      ),
      series: monthlySeries(rows, 12, month),
      paidForHousehold: sumMinor(paidInHouseholds.map((a) => ({ amountMinor: a.total }))),
      householdCurrency,
      householdName: current?.household.name ?? null,
      householdLeft: !!current?.leftAt,
      timeZone: zone,
    };
  }
}

/**
 * `previous` month's days that match the part of `month` already lived: up to today's day of the
 * month (clamped to `previous`'s length) while `month` is in progress, or all of it once it is over.
 */
function sameDaysOf(previous: string, month: string, today: string) {
  const full = monthRange(previous);
  if (!today.startsWith(month)) return full;
  const day = today.slice(8, 10);
  const to = `${previous}-${day}` < full.to ? `${previous}-${day}` : full.to;
  return { from: full.from, to };
}
