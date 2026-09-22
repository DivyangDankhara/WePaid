import type { MemberContext } from "@/application/context";
import { notFound } from "@/application/errors";
import type { Repositories } from "@/application/ports/repositories";
import type { PersonalContext } from "@/application/use-cases/personal";
import {
  budgetStatus,
  categorySpend,
  type BudgetStatus,
} from "@/domain/budget";
import {
  currentMonthKey,
  monthRange,
  shiftMonthKey,
  startOfYearISO,
  todayISO,
} from "@/domain/dates";
import type { Item, Member } from "@/domain/entities";
import {
  costOfOwnership,
  filterRange,
  firstPaidDates,
  itemMemberMatrix,
  itemTotals,
  labelBreakdown,
  memberTotals,
  monthlySeries,
  presenceOf,
  rankItems,
  sumMinor,
  type DateRange,
  type ExpenseRow,
  type LabelTotal,
  type MonthPoint,
  type Ownership,
} from "@/domain/stats";

/**
 * Read-model summaries. Everything here is derived from the pure functions in
 * src/lib/stats.ts and src/lib/budget.ts over slim expense rows, so the web
 * dashboards and the mobile API return exactly the same numbers.
 */

const MONTH_RE = /^\d{4}-\d{2}$/;
export const resolveMonth = (month?: string) =>
  month && MONTH_RE.test(month) ? month : currentMonthKey();

export type MemberSummary = {
  memberId: string;
  displayName: string;
  color: string;
  role: "owner" | "member";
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
  monthDeltaPct: number | null;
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
  people: PeopleTotals;
  series: MonthPoint[];
};

function peopleTotals(
  rows: ExpenseRow[],
  members: Member[],
  householdCreatedAt: Date,
  range?: DateRange,
): PeopleTotals {
  const presenceCtx = { householdCreatedAt, firstPaid: firstPaidDates(rows) };
  const t = memberTotals(
    rows,
    members.map((m) => presenceOf(m, presenceCtx)),
    range,
  );
  const byId = new Map(members.map((m) => [m.id, m]));
  return {
    total: t.total,
    fairShare: t.fairShare,
    prorated: t.prorated,
    members: t.members.map((p) => {
      const m = byId.get(p.memberId)!;
      return { ...p, displayName: m.displayName, color: m.color, role: m.role };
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
  /** What this user paid into their household this month (0 without a household). */
  paidForHousehold: number;
  householdCurrency: string | null;
};

export function createSummaryUseCases(repos: Repositories) {
  return { dashboard, item, items, people, personal };

  async function dashboard(
    ctx: MemberContext,
    monthKey?: string,
  ): Promise<DashboardSummary> {
    const month = resolveMonth(monthKey);
    const today = todayISO();
    const [members, items, rows] = await Promise.all([
      repos.members.listActive(ctx.householdId),
      repos.items.list(ctx.householdId, { includeArchived: true }),
      repos.expenses.rows(ctx.householdId),
    ]);
    const lastMonth = shiftMonthKey(month, -1);
    const range = monthRange(month);
    const monthTotal = sumMinor(filterRange(rows, range));
    const lastMonthTotal = sumMinor(filterRange(rows, monthRange(lastMonth)));
    const yearTotal = sumMinor(
      filterRange(rows, {
        from: `${month.slice(0, 4)}-01-01`,
        to: monthRange(month).to,
      }),
    );
    const itemById = new Map(items.map((i) => [i.id, i]));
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
      yearTotal,
      allTimeTotal: sumMinor(rows),
      expenseCount: rows.length,
      itemCount: items.length,
      topItems: rankItems(itemTotals(rows, range))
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
      people: peopleTotals(rows, members, ctx.household.createdAt, range),
      series: monthlySeries(rows, 12, month),
    };
  }

  /** Every item with this-year / all-time totals, for the Items screen. */
  async function items(ctx: MemberContext): Promise<ItemsOverview> {
    const [list, rows] = await Promise.all([
      repos.items.list(ctx.householdId, { includeArchived: true }),
      repos.expenses.rows(ctx.householdId),
    ]);
    const year = itemTotals(rows, { from: startOfYearISO(), to: todayISO() });
    const all = itemTotals(rows);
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
    const month = resolveMonth(monthKey);
    const today = todayISO();
    const [allMembers, allRows] = await Promise.all([
      repos.members.listAll(ctx.householdId),
      repos.expenses.rows(ctx.householdId),
    ]);
    const rows = allRows.filter((r) => r.itemId === itemId);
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
      yearTotal: sumMinor(
        filterRange(rows, { from: startOfYearISO(), to: today }),
      ),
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
    const month = currentMonthKey();
    const today = todayISO();
    const range: DateRange =
      rangeKey === "month"
        ? monthRange(month)
        : rangeKey === "year"
          ? { from: startOfYearISO(), to: today }
          : { to: today };
    const [members, allMembers, items, rows] = await Promise.all([
      repos.members.listActive(ctx.householdId),
      repos.members.listAll(ctx.householdId),
      repos.items.list(ctx.householdId, { includeArchived: true }),
      repos.expenses.rows(ctx.householdId),
    ]);
    const totals = peopleTotals(rows, members, ctx.household.createdAt, range);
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
    const month = resolveMonth(monthKey);
    const today = todayISO();
    const range = monthRange(month);
    const membership = await repos.members.findActiveByUser(ctx.userId);
    const household = membership
      ? {
          householdId: membership.householdId,
          memberId: membership.id,
          currency: membership.household.currency,
        }
      : null;
    const [categories, rows, householdRows] = await Promise.all([
      repos.personal.listCategories(ctx.userId, { includeArchived: true }),
      repos.personal.rows(ctx.userId),
      household
        ? repos.expenses.rows(household.householdId)
        : Promise.resolve([] as ExpenseRow[]),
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
      overall: budgetStatus(
        ctx.profile.monthlyBudgetMinor,
        monthTotal,
        month,
        today,
      ),
      categories: categorySpend(rows, categories, month, today).map(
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
      paidForHousehold: household
        ? sumMinor(
            filterRange(householdRows, range).filter(
              (r) => r.paidByMemberId === household.memberId,
            ),
          )
        : 0,
      householdCurrency: household?.currency ?? null,
    };
  }
}

export type SummaryUseCases = ReturnType<typeof createSummaryUseCases>;
