import { assertEntryDateInZone } from "@wepaid/core/application/entry-date";
import { parseAmountOrThrow } from "@wepaid/core/application/amount";
import type { MemberContext } from "@wepaid/core/application/context";
import { badRequest, conflict, notFound, parseOrThrow } from "@wepaid/core/application/errors";
import { minorUnitsFor } from "@wepaid/core/domain/money";
import type { ExpenseFilters, Repositories } from "@wepaid/core/application/ports/repositories";
import { expenseInput } from "@wepaid/core/application/validation";
import { idArg } from "@wepaid/core/application/use-cases/args";
import { isValidMonthKey } from "@wepaid/core/domain/dates";
import { presenceFromPeriods, presentOn } from "@wepaid/core/domain/stats";
import type { Expense } from "@wepaid/core/domain/entities";

/**
 * Household expenses. Every use case takes the caller's MemberContext and is
 * scoped to that household — this is the whole authorization model, shared by
 * the web UI (server actions) and the HTTP API.
 */
export function createExpenseUseCases(repos: Repositories) {
  /**
   * Item and payer must belong to this household. When editing, a reference that
   * is *unchanged* is always accepted, even if the item has since been archived or
   * the payer has left — otherwise old expenses would become uneditable.
   */
  async function validateRefs(
    ctx: MemberContext,
    itemId: string,
    paidByMemberId: string,
    existing?: Pick<Expense, "itemId" | "paidByMemberId">,
  ) {
    const [item, payer] = await Promise.all([repos.items.findById(itemId, ctx.householdId), repos.members.findById(paidByMemberId, ctx.householdId)]);
    if (!item) throw badRequest("That item is not in your household", { itemId: ["Pick an item"] });
    if (item.isArchived && existing?.itemId !== itemId) {
      throw badRequest("That item is archived — unarchive it first", { itemId: ["Item is archived"] });
    }
    if (!payer) throw badRequest("That member is not in your household", { paidByMemberId: ["Pick a member"] });
    if (payer.leftAt && existing?.paidByMemberId !== paidByMemberId) {
      throw badRequest("That member has left the household", { paidByMemberId: ["Pick an active member"] });
    }
  }

  /**
   * Normalise the participant list to what gets stored.
   *
   * "Everyone" is stored as *no rows*, not as a snapshot of today's members —
   * so an expense marked for the whole household keeps meaning that as people
   * join and leave. A subset is stored explicitly.
   *
   * - Omitted (`undefined`): a new expense is for everyone; an edit keeps the
   *   list it had — a client that doesn't know about participants must never
   *   silently re-split an expense. Returns `undefined` for "leave as is".
   * - A list replaces it. Exactly the active members collapses to "everyone";
   *   a list that also names someone who has left stays explicit.
   * - New names must be active members. Someone who has since left may stay on
   *   an expense they were already on, because they really were there.
   */
  async function resolveParticipants(
    ctx: MemberContext,
    input: string[] | undefined,
    date: string,
    existing?: string[],
  ): Promise<string[] | undefined> {
    if (input === undefined) return existing ? undefined : [];

    const ids = [...new Set(input)];
    if (ids.length === 0) throw badRequest("Pick who this was for", { participantMemberIds: ["Pick at least one person"] });

    const active = await repos.members.listActive(ctx.householdId);
    const activeIds = new Set(active.map((m) => m.id));
    const kept = new Set(existing ?? []);
    for (const id of ids) {
      if (activeIds.has(id) || kept.has(id)) continue;
      const member = await repos.members.findById(id, ctx.householdId);
      if (!member) throw badRequest("That person is not in your household", { participantMemberIds: ["Not in your household"] });
      throw badRequest(`${member.displayName} has left the household`, {
        participantMemberIds: [`${member.displayName} has left — pick people who are still in the household`],
      });
    }
    // No rows means "everyone in the household on the expense's date", so a list collapses to that
    // only when it is exactly the people who were there on that date. Everyone active *today* on a
    // back-dated expense can be a different set (someone joined since), and is stored as named.
    const periods = await repos.members.listPeriods(ctx.householdId);
    const byMember = new Map<string, { startDate: string; endDate: string | null }[]>();
    for (const p of periods) byMember.set(p.memberId, [...(byMember.get(p.memberId) ?? []), p]);
    const presentThen = new Set(
      presenceFromPeriods([...byMember].map(([id, ps]) => ({ id, periods: ps })))
        .filter((m) => presentOn(m, date))
        .map((m) => m.id),
    );
    // Also only when they are all still here: a list naming someone who has left stays explicit.
    if (ids.length === presentThen.size && ids.every((id) => presentThen.has(id) && activeIds.has(id))) return [];
    return ids;
  }

  /**
   * Reuse the household's casing of a label it already uses, so "groceries"
   * joins "Groceries" instead of becoming a second label. The expense being
   * edited doesn't count, so the casing of a one-off can still be fixed.
   */
  async function canonicalLabel(ctx: MemberContext, label: string | null | undefined, expenseId?: string) {
    if (!label) return null;
    return (await repos.expenses.matchLabel(ctx.householdId, label, expenseId)) ?? label;
  }

  function checkFilters(filters: ExpenseFilters) {
    if (filters.month !== undefined && !isValidMonthKey(filters.month)) {
      throw badRequest("Use a month like 2026-09", { month: ["Use a month like 2026-09"] });
    }
    if (filters.year !== undefined && !/^\d{4}$/.test(filters.year)) {
      throw badRequest("Use a year like 2026", { year: ["Use a year like 2026"] });
    }
    return filters;
  }

  return {
    async list(ctx: MemberContext, filters: ExpenseFilters = {}) {
      return repos.expenses.list(ctx.householdId, checkFilters(filters));
    },
    /** Total + count for a filter (same conditions as `list`, so headers always match the rows). */
    async aggregate(ctx: MemberContext, filters: ExpenseFilters = {}) {
      return repos.expenses.aggregate(ctx.householdId, checkFilters(filters));
    },
    /** Each listed date's whole total and count under the same filters (a page may show only part of a day). */
    async dayTotals(ctx: MemberContext, filters: ExpenseFilters, dates: string[]) {
      return repos.expenses.dayTotals(ctx.householdId, { ...checkFilters(filters), limit: undefined, offset: undefined }, dates);
    },
    months: (ctx: MemberContext) => repos.expenses.months(ctx.householdId),

    async get(ctx: MemberContext, id: string) {
      const row = await repos.expenses.findById(idArg(id, "Expense"), ctx.householdId);
      if (!row) throw notFound("Expense");
      return row;
    },

    async create(ctx: MemberContext, input: unknown): Promise<Expense> {
      const { itemId, paidByMemberId, amount, date, label, note, participantMemberIds } = parseOrThrow(expenseInput, input);
      assertEntryDateInZone(date, ctx.household.timeZone);
      await validateRefs(ctx, itemId, paidByMemberId);
      const participants = (await resolveParticipants(ctx, participantMemberIds, date)) ?? [];
      const created = await repos.expenses.create(
        {
          householdId: ctx.householdId,
          itemId,
          paidByMemberId,
          amountMinor: parseAmountOrThrow(amount, ctx.household.currency),
          date,
          label: await canonicalLabel(ctx, label),
          note: note || null,
          createdByMemberId: ctx.member.id,
        },
        participants,
      );
      // The currency can change only while nothing is recorded, so this is the one window: the amount
      // was read in the currency this request started with. If it moved meanwhile (INR → JPY is ×100),
      // take the expense back out rather than keep a wrong amount.
      const now = await repos.households.findById(ctx.householdId);
      if (now && minorUnitsFor(now.currency) !== minorUnitsFor(ctx.household.currency)) {
        await repos.expenses.delete(created.id, ctx.householdId);
        throw conflict(`The household's currency just changed to ${now.currency}. Enter the amount again.`);
      }
      return created;
    },

    async update(ctx: MemberContext, id: string, input: unknown): Promise<Expense> {
      const existing = await repos.expenses.findById(idArg(id, "Expense"), ctx.householdId);
      if (!existing) throw notFound("Expense");
      const { itemId, paidByMemberId, amount, date, label, note, participantMemberIds } = parseOrThrow(expenseInput, input);
      assertEntryDateInZone(date, ctx.household.timeZone);
      await validateRefs(ctx, itemId, paidByMemberId, existing);
      const participants = await resolveParticipants(ctx, participantMemberIds, date, existing.participantMemberIds);
      return repos.expenses.update(
        id,
        {
          itemId,
          paidByMemberId,
          amountMinor: parseAmountOrThrow(amount, ctx.household.currency),
          date,
          label: await canonicalLabel(ctx, label, id),
          note: note || null,
        },
        participants,
      );
    },

    async delete(ctx: MemberContext, id: string): Promise<void> {
      if (!(await repos.expenses.delete(idArg(id, "Expense"), ctx.householdId))) throw notFound("Expense");
    },

    /** Label suggestions per active item, and every label used in the household. */
    async labels(ctx: MemberContext) {
      const items = await repos.items.list(ctx.householdId);
      const [byItem, all] = await Promise.all([repos.expenses.labelSuggestionsByItem(ctx.householdId, items), repos.expenses.distinctLabels(ctx.householdId)]);
      return { byItem, all };
    },
  };
}
