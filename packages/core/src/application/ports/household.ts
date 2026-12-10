/** Port: Households and their members. Implemented in src/infrastructure/repositories. */
import type { Household, Member, MemberPeriod } from "@wepaid/core/domain/entities";
import type { ExpenseRow } from "@wepaid/core/domain/stats";

export type MemberWithHousehold = Member & { household: Household };

export type MemberWithEmail = Member & { email: string };

export interface HouseholdRepository {
  findById(id: string): Promise<Household | null>;
  findByInviteCode(code: string): Promise<Household | null>;
  create(data: { name: string; currency: string; inviteCode: string }): Promise<Household>;
  update(id: string, patch: Partial<Pick<Household, "name" | "currency" | "timeZone" | "inviteCode">>): Promise<Household>;
  /**
   * Slim rows of one item's expenses (no participants), for the item summary —
   * so it never loads the whole household's history. A read-model query that
   * would sit better on ExpenseRepository; it lives here because that file had
   * another owner when it was needed.
   */
  itemExpenseRows(householdId: string, itemId: string): Promise<ExpenseRow[]>;
  /**
   * Atomic: the household, its owner and the owner's first membership period
   * (from `startDate`). Null — and nothing written — when the user already has
   * an active membership (a double-click can't create two).
   */
  createWithOwner(
    data: { name: string; currency: string; timeZone: string; inviteCode: string },
    owner: { userId: string; displayName: string; color: string },
    startDate: string,
  ): Promise<{ household: Household; member: Member } | null>;
}

/** When someone leaves or is removed. */
export type MembershipEnd = {
  leftAt: Date;
  /** YYYY-MM-DD; closes their open period (the day itself still counts). */
  endDate: string;
  /** Rotate the household's invite code in the same transaction: always, or only when nobody active is left. */
  rotateInviteCode?: { code: string; when: "always" | "ifEmpty" };
};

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
  /**
   * Atomic and conditional: only when `from` is still the active owner and `to`
   * an active member of the same household. False — and nothing written — otherwise.
   */
  transferOwnershipIfOwner(fromMemberId: string, toMemberId: string): Promise<boolean>;

  /** Every membership the user ever had (active or not), each with its household, oldest first. */
  listByUser(userId: string): Promise<MemberWithHousehold[]>;
  /** Every membership period of everyone who was ever in the household, oldest first. */
  listPeriods(householdId: string): Promise<MemberPeriod[]>;
  /** Move the start of a member's first period ("member since"). */
  setMemberSince(memberId: string, startDate: string): Promise<void>;
  /**
   * Atomic join: reactivates the user's previous row in this household (keeping
   * its first join date) or creates one, and opens a period from `startDate`.
   * Null — and nothing written — when the user already has an active membership.
   */
  join(data: { householdId: string; userId: string; displayName: string; color: string; startDate: string }): Promise<Member | null>;
  /** Atomic leave / removal: sets leftAt and closes the open period (and optionally rotates the invite code). */
  /**
   * End an active membership. Refused (`ownerless: true`, nothing written) when it would leave active
   * members with no active owner: checked inside the write, so a concurrent join or ownership transfer
   * can't slip between the check and the leave.
   */
  end(memberId: string, end: MembershipEnd): Promise<{ emptied: boolean; inviteCode: string | null; ownerless?: true }>;
}
