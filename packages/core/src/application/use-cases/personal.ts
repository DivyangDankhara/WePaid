import { foldKey } from "@wepaid/core/domain/text";
import { assertEntryDateInZone } from "@wepaid/core/application/entry-date";
import { parseAmountOrThrow, parseOptionalAmountOrThrow } from "@wepaid/core/application/amount";
import type { UserContext } from "@wepaid/core/application/context";
import { badRequest, conflict, notFound, parseOrThrow } from "@wepaid/core/application/errors";
import type { MemberWithHousehold } from "@wepaid/core/application/ports/household";
import type { PersonalExpenseFilters, Repositories } from "@wepaid/core/application/ports/repositories";
import { categoryInput, personalBudgetInput, personalExpenseInput } from "@wepaid/core/application/validation";
import { booleanArg, idArg } from "@wepaid/core/application/use-cases/args";
import { CURRENCIES } from "@wepaid/core/domain/constants";
import { DEFAULT_TIME_ZONE, canonicalTimeZone, isValidMonthKey, isValidTimeZone } from "@wepaid/core/domain/dates";
import type { PersonalCategory, PersonalExpense, PersonalProfile } from "@wepaid/core/domain/entities";
import { minorUnitsFor } from "@wepaid/core/domain/money";

/** A user plus their personal ledger (created on first use). */
export type PersonalContext = UserContext & { profile: PersonalProfile };

/**
 * The household the personal ledger takes its bearings from: the one you are
 * in, else the most recent one you were in, else none. Its zone decides
 * "today" in the ledger, and its currency is what "paid for the household" is
 * counted in. `memberships` in any order.
 */
export function ledgerHousehold(memberships: MemberWithHousehold[]): MemberWithHousehold | null {
  const current = memberships.find((m) => !m.leftAt);
  if (current) return current;
  // The one you left last, not the one you first joined last: rejoining an old household keeps its
  // first join date, so array order says nothing about which you were in most recently.
  return memberships.reduce<MemberWithHousehold | null>((latest, m) => (!latest || m.leftAt! > latest.leftAt! ? m : latest), null);
}

/**
 * The time zone "today" follows in the personal ledger: the household you are in; else your own
 * (reported by your device); else the last household you were in; else the default.
 */
export function ledgerTimeZone(memberships: MemberWithHousehold[], ownZone?: string | null): string {
  const current = memberships.find((m) => !m.leftAt);
  return current?.household.timeZone ?? ownZone ?? ledgerHousehold(memberships)?.household.timeZone ?? DEFAULT_TIME_ZONE;
}

export function createPersonalUseCases(repos: Repositories) {
  /**
   * Money stored in the ledger's currency that a currency change would
   * reinterpret: expenses and category budgets. The overall budget is not
   * counted — every budget save sends it again, parsed in the new currency.
   */
  async function hasAmounts(userId: string) {
    const [{ count }, categories] = await Promise.all([
      repos.personal.aggregate(userId),
      repos.personal.listCategories(userId, { includeArchived: true }),
    ]);
    return count > 0 || categories.some((c) => c.monthlyBudgetMinor !== null);
  }

  /** Two categories with the same name (in any case, archived ones included) look identical everywhere. */
  async function assertNameFree(ctx: PersonalContext, name: string, exceptId?: string) {
    const key = foldKey(name);
    const clash = (await repos.personal.listCategories(ctx.userId, { includeArchived: true })).find(
      (c) => c.id !== exceptId && foldKey(c.name) === key,
    );
    if (clash) {
      const where = clash.isArchived ? " (archived: unarchive it instead)" : "";
      throw badRequest(`You already have a category called ${clash.name}${where}`, { name: [`You already have ${clash.name}${where}`] });
    }
  }

  function checkFilters(filters: PersonalExpenseFilters) {
    if (filters.month !== undefined && !isValidMonthKey(filters.month)) {
      throw badRequest("Use a month like 2026-09", { month: ["Use a month like 2026-09"] });
    }
    return filters;
  }

  async function ownCategory(ctx: PersonalContext, id: string, { allowArchived = true } = {}) {
    const category = await repos.personal.findCategory(id, ctx.userId);
    if (!category) throw badRequest("Pick one of your categories", { categoryId: ["Pick a category"] });
    if (!allowArchived && category.isArchived) throw badRequest("That category is archived", { categoryId: ["Category is archived"] });
    return category;
  }

  function toCategoryRow(data: ReturnType<typeof categoryInput.parse>, currency: string) {
    return {
      name: data.name,
      emoji: data.emoji,
      monthlyBudgetMinor: parseOptionalAmountOrThrow(data.monthlyBudget, currency, "monthlyBudget"),
    };
  }

  return {
    /**
     * The personal ledger hangs off the user, not a household — so it keeps
     * working after leaving one. The household's currency seeds it when present.
     */
    async withProfile(user: UserContext): Promise<PersonalContext> {
      const membership = await repos.members.findActiveByUser(user.userId);
      const profile = await repos.personal.ensureProfile(user.userId, membership?.household.currency ?? "INR");
      return { ...user, profile };
    },

    /** The zone that decides "today" in your ledger; works with or without a household. */
    async timeZone(ctx: PersonalContext): Promise<string> {
      return ledgerTimeZone(await repos.members.listByUser(ctx.userId), ctx.profile.timeZone);
    },

    /** Your device's zone, for "today" when you are in no household. Unknown zones are ignored. */
    async rememberTimeZone(ctx: PersonalContext, zone: unknown): Promise<void> {
      if (typeof zone !== "string" || !isValidTimeZone(zone)) return;
      const canonical = canonicalTimeZone(zone);
      if (canonical !== ctx.profile.timeZone) await repos.personal.updateProfile(ctx.userId, { timeZone: canonical });
    },

    // --- Expenses ---
    async listExpenses(ctx: PersonalContext, filters: PersonalExpenseFilters = {}) {
      return repos.personal.listExpenses(ctx.userId, checkFilters(filters));
    },
    async aggregate(ctx: PersonalContext, filters: PersonalExpenseFilters = {}) {
      return repos.personal.aggregate(ctx.userId, checkFilters(filters));
    },
    months: (ctx: PersonalContext) => repos.personal.months(ctx.userId),

    async getExpense(ctx: PersonalContext, id: string) {
      const row = await repos.personal.findExpense(idArg(id, "Expense"), ctx.userId);
      if (!row) throw notFound("Expense");
      return row;
    },

    async createExpense(ctx: PersonalContext, input: unknown): Promise<PersonalExpense> {
      const { categoryId, amount, date, label, note } = parseOrThrow(personalExpenseInput, input);
      // Your ledger's tomorrow, not the server's.
      assertEntryDateInZone(date, ledgerTimeZone(await repos.members.listByUser(ctx.userId), ctx.profile.timeZone));
      await ownCategory(ctx, categoryId, { allowArchived: false });
      return repos.personal.createExpense({
        userId: ctx.userId,
        categoryId,
        amountMinor: parseAmountOrThrow(amount, ctx.profile.currency),
        date,
        label: label || null,
        note: note || null,
      });
    },

    async updateExpense(ctx: PersonalContext, id: string, input: unknown): Promise<PersonalExpense> {
      const existing = await repos.personal.findExpense(idArg(id, "Expense"), ctx.userId);
      if (!existing) throw notFound("Expense");
      const { categoryId, amount, date, label, note } = parseOrThrow(personalExpenseInput, input);
      // Your ledger's tomorrow, not the server's.
      assertEntryDateInZone(date, ledgerTimeZone(await repos.members.listByUser(ctx.userId), ctx.profile.timeZone));
      // An unchanged category is fine even if archived since.
      await ownCategory(ctx, categoryId, { allowArchived: categoryId === existing.categoryId });
      return repos.personal.updateExpense(id, {
        categoryId,
        amountMinor: parseAmountOrThrow(amount, ctx.profile.currency),
        date,
        label: label || null,
        note: note || null,
      });
    },

    async deleteExpense(ctx: PersonalContext, id: string): Promise<void> {
      if (!(await repos.personal.deleteExpense(idArg(id, "Expense"), ctx.userId))) throw notFound("Expense");
    },

    labels: (ctx: PersonalContext) => repos.personal.labelSuggestions(ctx.userId),

    // --- Categories ---
    listCategories: (ctx: PersonalContext, opts: { includeArchived?: boolean } = {}) => repos.personal.listCategories(ctx.userId, opts),

    /** Active categories ordered by most recent use. */
    async listCategoriesByRecency(ctx: PersonalContext) {
      const [categories, recency] = await Promise.all([repos.personal.listCategories(ctx.userId), repos.personal.categoryRecency(ctx.userId)]);
      return [...categories].sort((a, b) => (recency.get(b.id) ?? 0) - (recency.get(a.id) ?? 0) || a.sortOrder - b.sortOrder);
    },

    async createCategory(ctx: PersonalContext, input: unknown): Promise<PersonalCategory> {
      const data = parseOrThrow(categoryInput, input);
      await assertNameFree(ctx, data.name);
      // After the last one, not "how many there are": after a delete that count is already taken.
      const all = await repos.personal.listCategories(ctx.userId, { includeArchived: true });
      const sortOrder = Math.max(-1, ...all.map((c) => c.sortOrder)) + 1;
      return repos.personal.createCategory({ userId: ctx.userId, sortOrder, ...toCategoryRow(data, ctx.profile.currency) });
    },

    async updateCategory(ctx: PersonalContext, id: string, input: unknown): Promise<PersonalCategory> {
      if (!(await repos.personal.findCategory(idArg(id, "Category"), ctx.userId))) throw notFound("Category");
      const data = parseOrThrow(categoryInput, input);
      await assertNameFree(ctx, data.name, id);
      const row = toCategoryRow(data, ctx.profile.currency);
      // PATCH: a budget left out stays as it is; send null or "" to clear it.
      if (data.monthlyBudget === undefined) {
        return repos.personal.updateCategory(id, { name: row.name, emoji: row.emoji });
      }
      return repos.personal.updateCategory(id, row);
    },

    async setCategoryArchived(ctx: PersonalContext, id: string, archived: boolean): Promise<PersonalCategory> {
      const isArchived = booleanArg(archived, "archived");
      if (!(await repos.personal.findCategory(idArg(id, "Category"), ctx.userId))) throw notFound("Category");
      return repos.personal.updateCategory(id, { isArchived });
    },

    /** Archived categories with no expenses at all: the only ones Delete can remove (others stay archived for history). */
    async deletableCategoryIds(ctx: PersonalContext): Promise<string[]> {
      const archived = (await repos.personal.listCategories(ctx.userId, { includeArchived: true })).filter((c) => c.isArchived);
      const counts = await Promise.all(archived.map((c) => repos.personal.countCategoryExpenses(c.id)));
      return archived.filter((_, i) => counts[i] === 0).map((c) => c.id);
    },

    /** Hard delete only when unused — otherwise archive. */
    async deleteCategory(ctx: PersonalContext, id: string): Promise<void> {
      if (!(await repos.personal.findCategory(idArg(id, "Category"), ctx.userId))) throw notFound("Category");
      if ((await repos.personal.countCategoryExpenses(id)) > 0) throw conflict("This category has expenses — archive it instead");
      await repos.personal.deleteCategory(id);
    },

    // --- Budget & currency ---
    /**
     * Overall budget and currency. Amounts are stored in minor units and are
     * relabelled, not converted, so once spending or category budgets exist the
     * currency may only change to one with the same number of decimals
     * (INR → USD relabels; INR → JPY would make every amount 100× bigger).
     */
    async updateBudget(ctx: PersonalContext, input: unknown): Promise<PersonalProfile> {
      const data = parseOrThrow(personalBudgetInput, input);
      const from = ctx.profile.currency;
      if (data.currency !== from && minorUnitsFor(data.currency) !== minorUnitsFor(from) && (await hasAmounts(ctx.userId))) {
        const decimals = (c: string) => (minorUnitsFor(c) === 0 ? "no decimals" : `${minorUnitsFor(c)} decimals`);
        const factor = 10 ** Math.abs(minorUnitsFor(from) - minorUnitsFor(data.currency));
        throw conflict(
          `Your currency can't change from ${from} to ${data.currency} once spending or category budgets are recorded: ${from} has ${decimals(from)} and ${data.currency} has ${decimals(data.currency)}, so every amount would change ${factor}×. Amounts are relabelled, not converted.`,
        );
      }
      // A budget left out stays as it is (at the same face value if the currency's decimals change:
      // ₹1,000 stays 1,000); send null or "" to clear it.
      const monthlyBudgetMinor =
        data.monthlyBudget === undefined
          ? ctx.profile.monthlyBudgetMinor === null
            ? null
            : Math.round(ctx.profile.monthlyBudgetMinor * 10 ** (minorUnitsFor(data.currency) - minorUnitsFor(from)))
          : parseOptionalAmountOrThrow(data.monthlyBudget, data.currency, "monthlyBudget");
      return repos.personal.updateProfile(ctx.userId, { monthlyBudgetMinor, currency: data.currency, ...(data.timeZone ? { timeZone: data.timeZone } : {}) });
    },

    /** Currencies the ledger may switch to now: any while nothing is recorded, otherwise the same number of decimals. */
    async allowedCurrencies(ctx: PersonalContext): Promise<string[]> {
      const all = CURRENCIES.map((c) => c.code as string);
      if (!(await hasAmounts(ctx.userId))) return all;
      const decimals = minorUnitsFor(ctx.profile.currency);
      return all.filter((c) => minorUnitsFor(c) === decimals);
    },
  };
}
