/** Port: Friends, groups, shared expenses and settlements. Implemented in src/infrastructure/repositories. */
import type { ExpenseShare, Friend, FriendGroup, Friendship, Settlement, SharedExpense } from "@wepaid/core/domain/entities";

/** A person you can put on a shared expense: an accepted friend or a household co-member. */
export type Participant = {
  userId: string;
  name: string;
  /**
   * Only for your accepted friends. Housemates, fellow group members and
   * people you only share history with get null — an email is shared by
   * friending someone, not by ending up on the same bill.
   */
  email: string | null;
  color: string;
  /** True when they are in your household — they appear without being friended. */
  viaHousehold: boolean;
};

export type PendingRequest = {
  friendshipId: string;
  /** `color` is their identity colour, as they will appear once accepted. */
  user: { userId: string; name: string; email: string; color: string };
  createdAt: Date;
};

/** Members come without emails — the use cases add them back for the viewer's own friends. */
export type GroupWithMembers = FriendGroup & { members: Participant[] };

export type SharedExpenseWithRefs = SharedExpense & {
  paidBy: { userId: string; name: string };
  /** `color` is each person's identity colour — screens prefer a housemate's household colour when they have it. */
  shares: (ExpenseShare & { name: string; color: string })[];
  group: { id: string; name: string; emoji: string } | null;
};

export type SettlementWithRefs = Settlement & {
  from: { userId: string; name: string };
  to: { userId: string; name: string };
};

export type SharedExpenseFilters = {
  groupId?: string;
  /** Only expenses this person is also on — the per-friend ledger. */
  withUserId?: string;
  month?: string;
  q?: string;
  limit?: number;
  offset?: number;
};

export type SettlementFilters = {
  groupId?: string;
  /** Only settlements with this person — the per-friend ledger. */
  withUserId?: string;
  limit?: number;
  offset?: number;
};

/** The minimal rows the pure balance maths needs. Every row carries its currency — balances are never mixed across currencies. */
export type BalanceSource = {
  expenses: { paidByUserId: string; groupId: string | null; currency: string; shares: { userId: string; shareMinor: number }[] }[];
  settlements: { fromUserId: string; toUserId: string; groupId: string | null; amountMinor: number; currency: string }[];
};

export interface FriendRepository {
  findUserByEmail(email: string): Promise<{ userId: string; name: string; email: string } | null>;
  /** Several people at once, as participants (`viaHousehold: false`, identity colour, no email). Unknown ids are skipped. */
  findUsers(userIds: string[]): Promise<Participant[]>;
  /**
   * True when the two have ever been on the same shared expense or settled up
   * with each other — the test for who you may still look at and settle with
   * after a friendship or a household ends.
   */
  hasSharedHistory(userA: string, userB: string): Promise<boolean>;

  findFriendship(userA: string, userB: string): Promise<Friendship | null>;
  findFriendshipById(id: string): Promise<Friendship | null>;
  /** Null when the pair already has a row — e.g. both sent a request at the same moment. Never throws on the duplicate. */
  createFriendship(data: { userAId: string; userBId: string; requestedByUserId: string }): Promise<Friendship | null>;
  acceptFriendship(id: string): Promise<Friendship>;
  deleteFriendship(id: string): Promise<void>;

  /** Accepted friends only. */
  listFriends(userId: string): Promise<Friend[]>;
  listIncomingRequests(userId: string): Promise<PendingRequest[]>;
  /** Requests this user sent and the other person hasn't accepted: `user.name` is their email, never their account name. */
  listOutgoingRequests(userId: string): Promise<PendingRequest[]>;
  /** Accepted friends plus active household co-members, deduped. Email only for the friends. */
  listParticipants(userId: string): Promise<Participant[]>;

  listGroups(userId: string): Promise<GroupWithMembers[]>;
  findGroup(id: string): Promise<GroupWithMembers | null>;
  createGroup(data: { name: string; emoji: string; currency: string; createdByUserId: string }, memberIds: string[]): Promise<FriendGroup>;
  /** Rename and, when `memberIds` is given, replace the member list — all in one transaction. */
  /**
   * `guard` runs inside the write with the group's balances as they are at that moment; throwing
   * from it cancels the update (a concurrent expense can't slip in between a check and the removal).
   */
  updateGroup(
    id: string,
    patch: Partial<Pick<FriendGroup, "name" | "emoji" | "currency">>,
    memberIds?: string[],
    guard?: (source: BalanceSource) => void,
  ): Promise<FriendGroup>;
  /**
   * Delete a group only if no expense or settlement points at it, checked in
   * the same statement so nothing can slip in between. False when it has history.
   */
  deleteGroup(id: string): Promise<boolean>;

  listExpenses(userId: string, filters?: SharedExpenseFilters): Promise<SharedExpenseWithRefs[]>;
  findExpense(id: string): Promise<SharedExpenseWithRefs | null>;
  /** `guard`, for a group expense, runs inside the write with the group's current member ids; throwing cancels it. */
  createExpense(
    data: Omit<SharedExpense, "id" | "createdAt" | "updatedAt">,
    shares: { userId: string; shareMinor: number }[],
    guard?: (groupMemberIds: string[]) => void,
  ): Promise<SharedExpense>;
  updateExpense(
    id: string,
    patch: Partial<Pick<SharedExpense, "groupId" | "paidByUserId" | "amountMinor" | "currency" | "date" | "label" | "note" | "splitMode">>,
    shares: { userId: string; shareMinor: number }[],
    guard?: (groupMemberIds: string[]) => void,
  ): Promise<SharedExpense>;
  deleteExpense(id: string): Promise<boolean>;

  /** Settlements this user is a party to, newest first. */
  listSettlements(userId: string, filters?: SettlementFilters): Promise<SettlementWithRefs[]>;
  findSettlement(id: string): Promise<Settlement | null>;
  createSettlement(data: Omit<Settlement, "id" | "createdAt">): Promise<Settlement>;
  deleteSettlement(id: string): Promise<boolean>;

  /** Everything touching this user, for netting balances. */
  balanceSource(userId: string): Promise<BalanceSource>;
  /** Every expense and settlement in one group, whoever is on it — for group-wide checks. */
  groupBalanceSource(groupId: string): Promise<BalanceSource>;
}
