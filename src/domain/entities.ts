/**
 * Domain entities as plain types. The database schema (infrastructure) is the
 * source of these shapes today; use cases and the UI only ever see these.
 */
import type { ItemCategory, MemberRole } from "@/domain/constants";

export type Household = {
  id: string;
  name: string;
  currency: string;
  inviteCode: string;
  createdAt: Date;
};

export type Member = {
  id: string;
  householdId: string;
  userId: string;
  role: MemberRole;
  displayName: string;
  color: string;
  joinedAt: Date;
  /** null = active */
  leftAt: Date | null;
};

export type Item = {
  id: string;
  householdId: string;
  name: string;
  category: ItemCategory;
  emoji: string;
  purchasePriceMinor: number | null;
  /** YYYY-MM-DD */
  purchaseDate: string | null;
  isArchived: boolean;
  notes: string | null;
  createdAt: Date;
};

export type Expense = {
  id: string;
  householdId: string;
  itemId: string;
  paidByMemberId: string;
  /** integer minor units */
  amountMinor: number;
  /** YYYY-MM-DD */
  date: string;
  label: string | null;
  note: string | null;
  createdByMemberId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type PersonalProfile = {
  userId: string;
  currency: string;
  monthlyBudgetMinor: number | null;
  createdAt: Date;
};

export type PersonalCategory = {
  id: string;
  userId: string;
  name: string;
  emoji: string;
  monthlyBudgetMinor: number | null;
  sortOrder: number;
  isArchived: boolean;
  createdAt: Date;
};

export type PersonalExpense = {
  id: string;
  userId: string;
  categoryId: string;
  amountMinor: number;
  date: string;
  label: string | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};
