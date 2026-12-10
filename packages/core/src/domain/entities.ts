/**
 * Domain entities as plain types. The database schema (infrastructure) is the
 * source of these shapes today; use cases and the UI only ever see these.
 */
import type { FriendshipStatus, ItemCategory, MemberRole, SplitMode } from "@wepaid/core/domain/constants";

export type Household = {
  id: string;
  name: string;
  currency: string;
  /** IANA zone that decides "today" and "this month" for this household. */
  timeZone: string;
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
  /** When they first joined. Rejoining does not change it; see MemberPeriod for the stretches they were here. */
  joinedAt: Date;
  /** null = active */
  leftAt: Date | null;
};

/**
 * One stretch of time a member was in the household. Joining opens one,
 * leaving closes it, rejoining opens a new one. Dates are YYYY-MM-DD, inclusive.
 */
export type MemberPeriod = {
  id: string;
  memberId: string;
  startDate: string;
  /** null = still a member */
  endDate: string | null;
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
  /** IANA zone from the person's device; null until a client reports it. */
  timeZone: string | null;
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

// --- Friends & shared expenses ---------------------------------------------------

/**
 * A friendship is stored once per pair, not twice. `userAId`/`userBId` are
 * sorted so the same two people can never produce two rows in either direction.
 */
export type Friendship = {
  id: string;
  userAId: string;
  userBId: string;
  requestedByUserId: string;
  status: FriendshipStatus;
  createdAt: Date;
  respondedAt: Date | null;
};

/** A friend as the viewer sees them: the other person, plus how you stand. */
export type Friend = {
  userId: string;
  name: string;
  email: string;
  color: string;
  friendshipId: string;
  since: Date;
};

export type FriendGroup = {
  id: string;
  name: string;
  emoji: string;
  currency: string;
  /** null once the creator's account is gone; nothing depends on it. */
  createdByUserId: string | null;
  createdAt: Date;
};

export type SharedExpense = {
  id: string;
  /** null = an ad-hoc expense with hand-picked people. */
  groupId: string | null;
  paidByUserId: string;
  amountMinor: number;
  currency: string;
  date: string;
  label: string | null;
  note: string | null;
  splitMode: SplitMode;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type ExpenseShare = {
  expenseId: string;
  userId: string;
  shareMinor: number;
};

export type Settlement = {
  id: string;
  groupId: string | null;
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
  currency: string;
  date: string;
  note: string | null;
  createdByUserId: string;
  createdAt: Date;
};
