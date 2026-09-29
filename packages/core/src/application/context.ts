import type { Household, Member } from "@wepaid/core/domain/entities";

/** A signed-in user — enough for personal-ledger and onboarding operations. */
export type UserContext = {
  userId: string;
  user: { id: string; name: string; email: string };
};

/** A signed-in user with an active household membership — required for household operations. */
export type MemberContext = UserContext & {
  member: Member;
  household: Household;
  householdId: string;
};
