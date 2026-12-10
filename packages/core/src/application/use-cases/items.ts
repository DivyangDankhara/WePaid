import { foldKey } from "@wepaid/core/domain/text";
import type { z } from "zod";
import { parseOptionalAmountOrThrow } from "@wepaid/core/application/amount";
import type { MemberContext } from "@wepaid/core/application/context";
import { badRequest, conflict, notFound, parseOrThrow } from "@wepaid/core/application/errors";
import type { Repositories } from "@wepaid/core/application/ports/repositories";
import { itemInput } from "@wepaid/core/application/validation";
import { booleanArg, idArg } from "@wepaid/core/application/use-cases/args";
import type { Item } from "@wepaid/core/domain/entities";

export function createItemUseCases(repos: Repositories) {
  /** Partial on purpose: an edit sends only what it changes. */
  const itemPatch = itemInput.partial();
  type ItemRow = Pick<Item, "name" | "category" | "emoji" | "purchasePriceMinor" | "purchaseDate" | "notes">;

  /**
   * The fields present in `data`, as stored. Omitted = unchanged; an explicit
   * null or blank clears the optional ones (price, date, notes).
   */
  function toRow(data: z.output<typeof itemPatch>, currency: string): Partial<ItemRow> {
    const row: Partial<ItemRow> = {};
    if (data.name !== undefined) row.name = data.name;
    if (data.category !== undefined) row.category = data.category;
    if (data.emoji !== undefined) row.emoji = data.emoji;
    if (data.purchasePrice !== undefined) row.purchasePriceMinor = parseOptionalAmountOrThrow(data.purchasePrice, currency, "purchasePrice");
    if (data.purchaseDate !== undefined) row.purchaseDate = data.purchaseDate || null;
    if (data.notes !== undefined) row.notes = data.notes || null;
    return row;
  }

  async function get(ctx: MemberContext, id: string): Promise<Item> {
    const item = await repos.items.findById(idArg(id, "Item"), ctx.householdId);
    if (!item) throw notFound("Item");
    return item;
  }

  async function assertNameFree(ctx: MemberContext, name: string, exceptId?: string) {
    const key = foldKey(name);
    const clash = (await repos.items.list(ctx.householdId, { includeArchived: true })).find((it) => it.id !== exceptId && foldKey(it.name) === key);
    if (clash) {
      const where = clash.isArchived ? " (archived: unarchive it instead)" : "";
      throw badRequest(`There is already an item called ${clash.name}${where}`, { name: [`${clash.name} already exists${where}`] });
    }
  }

  return {
    list: (ctx: MemberContext, opts: { includeArchived?: boolean } = {}) => repos.items.list(ctx.householdId, opts),
    get,

    /** Active items ordered by most recent use — the add form wants the likely pick first. */
    async listByRecency(ctx: MemberContext) {
      const [items, recency] = await Promise.all([repos.items.list(ctx.householdId), repos.items.recency(ctx.householdId)]);
      return [...items].sort((a, b) => (recency.get(b.id) ?? 0) - (recency.get(a.id) ?? 0) || a.name.localeCompare(b.name));
    },

    /** "Car" and "car" would be two chips nobody can tell apart; archived items count too. */
    async create(ctx: MemberContext, input: unknown): Promise<Item> {
      const data = parseOrThrow(itemInput, input);
      await assertNameFree(ctx, data.name);
      return repos.items.create({
        householdId: ctx.householdId,
        name: data.name,
        category: data.category,
        emoji: data.emoji,
        purchasePriceMinor: null,
        purchaseDate: null,
        notes: null,
        ...toRow(data, ctx.household.currency),
      });
    },

    /** PATCH semantics: fields left out keep their values; `null` clears price, date or notes. */
    async update(ctx: MemberContext, id: string, input: unknown): Promise<Item> {
      const existing = await get(ctx, id);
      const row = toRow(parseOrThrow(itemPatch, input), ctx.household.currency);
      if (Object.keys(row).length === 0) return existing;
      if (row.name !== undefined) await assertNameFree(ctx, row.name, id);
      return repos.items.update(id, row);
    },

    async setArchived(ctx: MemberContext, id: string, archived: boolean): Promise<Item> {
      const isArchived = booleanArg(archived, "archived");
      await get(ctx, id);
      return repos.items.update(id, { isArchived });
    },

    /** Hard delete is only allowed for items with no expenses — archive otherwise. */
    async delete(ctx: MemberContext, id: string): Promise<void> {
      await get(ctx, id);
      if ((await repos.items.countExpenses(id, ctx.householdId)) > 0) throw conflict("This item has expenses — archive it instead");
      await repos.items.delete(id, ctx.householdId);
    },

    async countExpenses(ctx: MemberContext, id: string) {
      return repos.items.countExpenses(idArg(id, "Item"), ctx.householdId);
    },
  };
}
