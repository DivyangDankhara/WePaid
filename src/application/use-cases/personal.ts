import type { UserContext } from "@/application/context";
import { badRequest, conflict, notFound, parseOrThrow } from "@/application/errors";
import type { PersonalExpenseFilters, Repositories } from "@/application/ports/repositories";
import { categoryInput, personalBudgetInput, personalExpenseInput } from "@/application/validation";
import type { PersonalCategory, PersonalExpense, PersonalProfile } from "@/domain/entities";
import { toMinor } from "@/domain/money";

/** A user plus their personal ledger (created on first use). */
export type PersonalContext = UserContext & { profile: PersonalProfile };

export function createPersonalUseCases(repos: Repositories) {
  function parseAmount(amount: string, currency: string) {
    const minor = toMinor(amount, currency);
    if (minor === null || minor <= 0) throw badRequest("Enter an amount above zero", { amount: ["Enter an amount above zero"] });
    return minor;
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
      monthlyBudgetMinor: data.monthlyBudget ? toMinor(data.monthlyBudget, currency) || null : null,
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

    // --- Expenses ---
    listExpenses: (ctx: PersonalContext, filters: PersonalExpenseFilters = {}) => repos.personal.listExpenses(ctx.userId, filters),
    aggregate: (ctx: PersonalContext, filters: PersonalExpenseFilters = {}) => repos.personal.aggregate(ctx.userId, filters),
    months: (ctx: PersonalContext) => repos.personal.months(ctx.userId),

    async getExpense(ctx: PersonalContext, id: string) {
      const row = await repos.personal.findExpense(id, ctx.userId);
      if (!row) throw notFound("Expense");
      return row;
    },

    async createExpense(ctx: PersonalContext, input: unknown): Promise<PersonalExpense> {
      const { categoryId, amount, date, label, note } = parseOrThrow(personalExpenseInput, input);
      await ownCategory(ctx, categoryId, { allowArchived: false });
      return repos.personal.createExpense({
        userId: ctx.userId,
        categoryId,
        amountMinor: parseAmount(amount, ctx.profile.currency),
        date,
        label: label || null,
        note: note || null,
      });
    },

    async updateExpense(ctx: PersonalContext, id: string, input: unknown): Promise<PersonalExpense> {
      const existing = await repos.personal.findExpense(id, ctx.userId);
      if (!existing) throw notFound("Expense");
      const { categoryId, amount, date, label, note } = parseOrThrow(personalExpenseInput, input);
      // An unchanged category is fine even if archived since.
      await ownCategory(ctx, categoryId, { allowArchived: categoryId === existing.categoryId });
      return repos.personal.updateExpense(id, {
        categoryId,
        amountMinor: parseAmount(amount, ctx.profile.currency),
        date,
        label: label || null,
        note: note || null,
      });
    },

    async deleteExpense(ctx: PersonalContext, id: string): Promise<void> {
      if (!(await repos.personal.deleteExpense(id, ctx.userId))) throw notFound("Expense");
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
      const sortOrder = await repos.personal.countCategories(ctx.userId);
      return repos.personal.createCategory({ userId: ctx.userId, sortOrder, ...toCategoryRow(data, ctx.profile.currency) });
    },

    async updateCategory(ctx: PersonalContext, id: string, input: unknown): Promise<PersonalCategory> {
      if (!(await repos.personal.findCategory(id, ctx.userId))) throw notFound("Category");
      return repos.personal.updateCategory(id, toCategoryRow(parseOrThrow(categoryInput, input), ctx.profile.currency));
    },

    async setCategoryArchived(ctx: PersonalContext, id: string, archived: boolean): Promise<PersonalCategory> {
      if (!(await repos.personal.findCategory(id, ctx.userId))) throw notFound("Category");
      return repos.personal.updateCategory(id, { isArchived: archived });
    },

    /** Hard delete only when unused — otherwise archive. */
    async deleteCategory(ctx: PersonalContext, id: string): Promise<void> {
      if (!(await repos.personal.findCategory(id, ctx.userId))) throw notFound("Category");
      if ((await repos.personal.countCategoryExpenses(id)) > 0) throw conflict("This category has expenses — archive it instead");
      await repos.personal.deleteCategory(id);
    },

    // --- Budget & currency ---
    updateBudget(ctx: PersonalContext, input: unknown): Promise<PersonalProfile> {
      const data = parseOrThrow(personalBudgetInput, input);
      return repos.personal.updateProfile(ctx.userId, {
        monthlyBudgetMinor: data.monthlyBudget ? toMinor(data.monthlyBudget, data.currency) || null : null,
        currency: data.currency,
      });
    },
  };
}

export type PersonalUseCases = ReturnType<typeof createPersonalUseCases>;
