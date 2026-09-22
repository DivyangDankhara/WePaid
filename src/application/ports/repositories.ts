/**
 * Ports: what the application needs from persistence, expressed in domain terms.
 * Implemented in src/infrastructure/repositories (Drizzle/SQLite). Use cases
 * depend only on these interfaces, never on a database.
 */
import type { ItemCategory } from "@/domain/constants";
import type { Expense, Household, Item, Member, PersonalCategory, PersonalExpense, PersonalProfile } from "@/domain/entities";
import type { ExpenseRow } from "@/domain/stats";

export type MemberWithHousehold = Member & { household: Household };
export type MemberWithEmail = Member & { email: string };

export type ExpenseFilters = {
  itemId?: string;
  memberId?: string;
  /** YYYY-MM */
  month?: string;
  label?: string;
  q?: string;
  limit?: number;
  offset?: number;
};
export type ExpenseWithRefs = Expense & {
  item: { id: string; name: string; emoji: string };
  paidBy: { id: string; displayName: string; color: string };
};

export type PersonalExpenseFilters = {
  categoryId?: string;
  month?: string;
  q?: string;
  limit?: number;
  offset?: number;
};
export type PersonalExpenseWithCategory = PersonalExpense & { category: { id: string; name: string; emoji: string } };

export interface HouseholdRepository {
  findById(id: string): Promise<Household | null>;
  findByInviteCode(code: string): Promise<Household | null>;
  create(data: { name: string; currency: string; inviteCode: string }): Promise<Household>;
  update(id: string, patch: Partial<Pick<Household, "name" | "currency" | "inviteCode">>): Promise<Household>;
}

export interface MemberRepository {
  findActiveByUser(userId: string): Promise<MemberWithHousehold | null>;
  findByHouseholdAndUser(householdId: string, userId: string): Promise<Member | null>;
  findById(id: string, householdId: string): Promise<Member | null>;
  listActive(householdId: string): Promise<Member[]>;
  listAll(householdId: string): Promise<MemberWithEmail[]>;
  usedColors(householdId: string): Promise<string[]>;
  create(data: Pick<Member, "householdId" | "userId" | "role" | "displayName" | "color">): Promise<Member>;
  update(id: string, patch: Partial<Pick<Member, "displayName" | "color" | "role" | "leftAt" | "joinedAt">>): Promise<Member>;
  /** Atomic: demote one, promote the other. */
  transferOwnership(fromMemberId: string, toMemberId: string): Promise<void>;
}

export interface ItemRepository {
  list(householdId: string, opts?: { includeArchived?: boolean }): Promise<Item[]>;
  findById(id: string, householdId: string): Promise<Item | null>;
  create(data: Omit<Item, "id" | "createdAt" | "isArchived">): Promise<Item>;
  update(id: string, patch: Partial<Omit<Item, "id" | "householdId" | "createdAt">>): Promise<Item>;
  delete(id: string, householdId: string): Promise<void>;
  countExpenses(itemId: string, householdId: string): Promise<number>;
  /** itemId → last time an expense was added (ms), for chip ordering. */
  recency(householdId: string): Promise<Map<string, number>>;
}

export interface ExpenseRepository {
  list(householdId: string, filters?: ExpenseFilters): Promise<ExpenseWithRefs[]>;
  findById(id: string, householdId: string): Promise<Expense | null>;
  /** Slim rows for the pure aggregation functions. */
  rows(householdId: string): Promise<ExpenseRow[]>;
  /** Total and count of everything matching the same filters `list` uses (ignores limit/offset). */
  aggregate(householdId: string, filters?: ExpenseFilters): Promise<{ total: number; count: number }>;
  /** Distinct YYYY-MM keys with data, newest first. */
  months(householdId: string): Promise<string[]>;
  create(data: Omit<Expense, "id" | "createdAt" | "updatedAt">): Promise<Expense>;
  update(id: string, patch: Partial<Pick<Expense, "itemId" | "paidByMemberId" | "amountMinor" | "date" | "label" | "note">>): Promise<Expense>;
  /** true when a row was deleted. */
  delete(id: string, householdId: string): Promise<boolean>;
  labelSuggestionsByItem(householdId: string, items: { id: string; category: ItemCategory }[]): Promise<Record<string, string[]>>;
  distinctLabels(householdId: string): Promise<string[]>;
}

export interface PersonalRepository {
  ensureProfile(userId: string, defaultCurrency: string): Promise<PersonalProfile>;
  updateProfile(userId: string, patch: Partial<Pick<PersonalProfile, "currency" | "monthlyBudgetMinor">>): Promise<PersonalProfile>;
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

/** Everything a use case can depend on. Built once in the composition root. */
export interface Repositories {
  households: HouseholdRepository;
  members: MemberRepository;
  items: ItemRepository;
  expenses: ExpenseRepository;
  personal: PersonalRepository;
}
