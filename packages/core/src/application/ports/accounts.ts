/** Port: Deleting a person's account. Implemented in src/infrastructure/repositories. */

/** The name a deleted person keeps wherever other people's records still mention them. */
export const FORMER_MEMBER_NAME = "Former member";

export interface AccountRepository {
  /**
   * Atomically erase a person. Gone: their own ledger (personal_*), friendships and pending
   * requests, sign-in methods and sessions; their name and email become a tombstone, so nobody can
   * sign in as them or find them. Kept, under FORMER_MEMBER_NAME: what other people's records need,
   * namely household expenses they paid, shared expenses, settlements and group membership, so
   * nobody else's totals or balances move.
   * `purgeHouseholdId`: a household nobody else was ever in, deleted with everything in it.
   */
  erase(userId: string, opts: { purgeHouseholdId: string | null }): Promise<void>;
}
