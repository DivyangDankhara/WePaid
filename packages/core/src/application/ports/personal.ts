/** Port: The personal ledger — private to one user. Implemented in src/infrastructure/repositories. */
import type { PersonalCategory, PersonalExpense, PersonalProfile } from "@wepaid/core/domain/entities";
import type { ExpenseRow } from "@wepaid/core/domain/stats";

export type PersonalExpenseFilters = {
  categoryId?: string;
  month?: string;
  q?: string;
  limit?: number;
  offset?: number;
};

export type PersonalExpenseWithCategory = PersonalExpense & { category: { id: string; name: string; emoji: string } };

export interface PersonalRepository {
  ensureProfile(userId: string, defaultCurrency: string): Promise<PersonalProfile>;
  updateProfile(userId: string, patch: Partial<Pick<PersonalProfile, "currency" | "monthlyBudgetMinor" | "timeZone">>): Promise<PersonalProfile>;
  listCategories(userId: string, opts?: { includeArchived?: boolean }): Promise<PersonalCategory[]>;
  findCategory(id: string, userId: string): Promise<PersonalCategory | null>;
  countCategories(userId: string): Promise<number>;
  createCategory(data: Omit<PersonalCategory, "id" | "createdAt" | "isArchived">): Promise<PersonalCategory>;
  updateCategory(id: string, patch: Partial<Pick<PersonalCategory, "name" | "emoji" | "monthlyBudgetMinor" | "isArchived">>): Promise<PersonalCategory>;
  deleteCategory(id: string): Promise<void>;
  countCategoryExpenses(categoryId: string): Promise<number>;
  categoryRecency(userId: string): Promise<Map<string, number>>;
  listExpenses(userId: string, filters?: PersonalExpenseFilters): Promise<PersonalExpenseWithCategory[]>;
  findExpense(id: string, userId: string): Promise<PersonalExpenseWithCategory | null>;
  rows(userId: string): Promise<(ExpenseRow & { categoryId: string })[]>;
  aggregate(userId: string, filters?: PersonalExpenseFilters): Promise<{ total: number; count: number }>;
  months(userId: string): Promise<string[]>;
  createExpense(data: Omit<PersonalExpense, "id" | "createdAt" | "updatedAt">): Promise<PersonalExpense>;
  updateExpense(id: string, patch: Partial<Pick<PersonalExpense, "categoryId" | "amountMinor" | "date" | "label" | "note">>): Promise<PersonalExpense>;
  deleteExpense(id: string, userId: string): Promise<boolean>;
  labelSuggestions(userId: string): Promise<Record<string, string[]>>;
}
