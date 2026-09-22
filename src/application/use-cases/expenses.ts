import type { MemberContext } from "@/application/context";
import { badRequest, notFound, parseOrThrow } from "@/application/errors";
import type { ExpenseFilters, Repositories } from "@/application/ports/repositories";
import { expenseInput } from "@/application/validation";
import type { Expense } from "@/domain/entities";
import { toMinor } from "@/domain/money";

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

  function parseAmount(amount: string, currency: string) {
    const minor = toMinor(amount, currency);
    if (minor === null || minor <= 0) throw badRequest("Enter an amount above zero", { amount: ["Enter an amount above zero"] });
    return minor;
  }

  return {
    list: (ctx: MemberContext, filters: ExpenseFilters = {}) => repos.expenses.list(ctx.householdId, filters),
    /** Total + count for a filter (same conditions as `list`, so headers always match the rows). */
    aggregate: (ctx: MemberContext, filters: ExpenseFilters = {}) => repos.expenses.aggregate(ctx.householdId, filters),
    months: (ctx: MemberContext) => repos.expenses.months(ctx.householdId),

    async get(ctx: MemberContext, id: string) {
      const row = await repos.expenses.findById(id, ctx.householdId);
      if (!row) throw notFound("Expense");
      return row;
    },

    async create(ctx: MemberContext, input: unknown): Promise<Expense> {
      const { itemId, paidByMemberId, amount, date, label, note } = parseOrThrow(expenseInput, input);
      await validateRefs(ctx, itemId, paidByMemberId);
      return repos.expenses.create({
        householdId: ctx.householdId,
        itemId,
        paidByMemberId,
        amountMinor: parseAmount(amount, ctx.household.currency),
        date,
        label: label || null,
        note: note || null,
        createdByMemberId: ctx.member.id,
      });
    },

    async update(ctx: MemberContext, id: string, input: unknown): Promise<Expense> {
      const existing = await repos.expenses.findById(id, ctx.householdId);
      if (!existing) throw notFound("Expense");
      const { itemId, paidByMemberId, amount, date, label, note } = parseOrThrow(expenseInput, input);
      await validateRefs(ctx, itemId, paidByMemberId, existing);
      return repos.expenses.update(id, {
        itemId,
        paidByMemberId,
        amountMinor: parseAmount(amount, ctx.household.currency),
        date,
        label: label || null,
        note: note || null,
      });
    },

    async delete(ctx: MemberContext, id: string): Promise<void> {
      if (!(await repos.expenses.delete(id, ctx.householdId))) throw notFound("Expense");
    },

    /** Label suggestions per active item, and every label used in the household. */
    async labels(ctx: MemberContext) {
      const items = await repos.items.list(ctx.householdId);
      const [byItem, all] = await Promise.all([repos.expenses.labelSuggestionsByItem(ctx.householdId, items), repos.expenses.distinctLabels(ctx.householdId)]);
      return { byItem, all };
    },
  };
}

export type ExpenseUseCases = ReturnType<typeof createExpenseUseCases>;
