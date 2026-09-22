import type { MemberContext } from "@/application/context";
import { conflict, notFound, parseOrThrow } from "@/application/errors";
import type { Repositories } from "@/application/ports/repositories";
import { itemInput } from "@/application/validation";
import type { Item } from "@/domain/entities";
import { toMinor } from "@/domain/money";

export function createItemUseCases(repos: Repositories) {
  function toRow(data: ReturnType<typeof itemInput.parse>, currency: string) {
    return {
      name: data.name,
      category: data.category,
      emoji: data.emoji,
      purchasePriceMinor: data.purchasePrice ? toMinor(data.purchasePrice, currency) : null,
      purchaseDate: data.purchaseDate || null,
      notes: data.notes || null,
    };
  }

  async function get(ctx: MemberContext, id: string): Promise<Item> {
    const item = await repos.items.findById(id, ctx.householdId);
    if (!item) throw notFound("Item");
    return item;
  }

  return {
    list: (ctx: MemberContext, opts: { includeArchived?: boolean } = {}) => repos.items.list(ctx.householdId, opts),
    get,

    /** Active items ordered by most recent use — the add form wants the likely pick first. */
    async listByRecency(ctx: MemberContext) {
      const [items, recency] = await Promise.all([repos.items.list(ctx.householdId), repos.items.recency(ctx.householdId)]);
      return [...items].sort((a, b) => (recency.get(b.id) ?? 0) - (recency.get(a.id) ?? 0) || a.name.localeCompare(b.name));
    },

    create: (ctx: MemberContext, input: unknown): Promise<Item> =>
      repos.items.create({ householdId: ctx.householdId, ...toRow(parseOrThrow(itemInput, input), ctx.household.currency) }),

    async update(ctx: MemberContext, id: string, input: unknown): Promise<Item> {
      await get(ctx, id);
      return repos.items.update(id, toRow(parseOrThrow(itemInput, input), ctx.household.currency));
    },

    async setArchived(ctx: MemberContext, id: string, archived: boolean): Promise<Item> {
      await get(ctx, id);
      return repos.items.update(id, { isArchived: archived });
    },

    /** Hard delete is only allowed for items with no expenses — archive otherwise. */
    async delete(ctx: MemberContext, id: string): Promise<void> {
      await get(ctx, id);
      if ((await repos.items.countExpenses(id, ctx.householdId)) > 0) throw conflict("This item has expenses — archive it instead");
      await repos.items.delete(id, ctx.householdId);
    },

    countExpenses: (ctx: MemberContext, id: string) => repos.items.countExpenses(id, ctx.householdId),
  };
}

export type ItemUseCases = ReturnType<typeof createItemUseCases>;
