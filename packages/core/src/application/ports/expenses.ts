/** Port: Household expenses. Implemented in src/infrastructure/repositories. */
import type { ItemCategory } from "@wepaid/core/domain/constants";
import type { Expense } from "@wepaid/core/domain/entities";
import type { DateRange, ExpenseRow, ItemTotal } from "@wepaid/core/domain/stats";

export type ExpenseFilters = {
  itemId?: string;
  memberId?: string;
  /** YYYY-MM */
  month?: string;
  /** YYYY: the calendar year (People's "This year" drills down with it). */
  year?: string;
  /** Matched case-insensitively. */
  label?: string;
  /** Contained in the label or note, literally (no wildcards), case-insensitively. */
  q?: string;
  limit?: number;
  offset?: number;
};

export type ExpenseWithRefs = Expense & {
  item: { id: string; name: string; emoji: string };
  paidBy: { id: string; displayName: string; color: string };
  /** Who it was for. Empty = the whole household that day. */
  participants: { memberId: string; displayName: string; color: string }[];
};

export interface ExpenseRepository {
  list(householdId: string, filters?: ExpenseFilters): Promise<ExpenseWithRefs[]>;
  findById(id: string, householdId: string): Promise<(Expense & { participantMemberIds: string[] }) | null>;
  /** Slim rows for the pure aggregation functions. */
  rows(householdId: string, range?: DateRange): Promise<ExpenseRow[]>;
  /** Total, count and latest date per item, summed in the database (the Items screen, all time or a range). */
  itemTotals(householdId: string, range?: DateRange): Promise<Map<string, ItemTotal>>;
  /** Total and count of everything matching the same filters `list` uses (ignores limit/offset). */
  aggregate(householdId: string, filters?: ExpenseFilters): Promise<{ total: number; count: number }>;
  /**
   * Total and count per date, for the given dates, under the same filters (ignores limit/offset):
   * a page of the list shows a day's real total even when the day runs past the page.
   */
  dayTotals(householdId: string, filters: ExpenseFilters, dates: string[]): Promise<Record<string, { total: number; count: number }>>;
  /** Distinct YYYY-MM keys with data, newest first. */
  months(householdId: string): Promise<string[]>;
  /** `participantMemberIds` empty means "everyone" and stores no rows. Atomic: the row and its participants land together. */
  create(data: Omit<Expense, "id" | "createdAt" | "updatedAt">, participantMemberIds: string[]): Promise<Expense>;
  /** Atomic. `participantMemberIds` replaces the list; `undefined` leaves it as it is. */
  update(
    id: string,
    patch: Partial<Pick<Expense, "itemId" | "paidByMemberId" | "amountMinor" | "date" | "label" | "note">>,
    participantMemberIds?: string[],
  ): Promise<Expense>;
  /** true when a row was deleted. */
  delete(id: string, householdId: string): Promise<boolean>;
  /**
   * Per item: labels used at least twice (case-insensitively, shown in their
   * most-used casing, most-used first), then the category's starter labels.
   */
  labelSuggestionsByItem(householdId: string, items: { id: string; category: ItemCategory }[]): Promise<Record<string, string[]>>;
  /** Every label used in the household, one entry per case-insensitive label (its most-used casing), A→Z. */
  distinctLabels(householdId: string): Promise<string[]>;
  /**
   * The most-used casing of an existing label that matches `label`
   * case-insensitively, or null. `excludeExpenseId` leaves the expense being
   * edited out, so fixing the casing of a one-off label is possible.
   */
  matchLabel(householdId: string, label: string, excludeExpenseId?: string): Promise<string | null>;
}
