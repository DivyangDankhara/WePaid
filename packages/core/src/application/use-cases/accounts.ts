import type { UserContext } from "@wepaid/core/application/context";
import { badRequest, parseOrThrow } from "@wepaid/core/application/errors";
import type { Repositories } from "@wepaid/core/application/ports/repositories";
import { deleteAccountInput } from "@wepaid/core/application/validation";
import type { createHouseholdUseCases } from "./household";

/**
 * Deleting your account. The rules are the household's own: an owner with other members hands
 * over ownership first, exactly as for leaving. What is erased and what other people keep is
 * the AccountRepository's contract (ports/accounts.ts).
 */
export function createAccountUseCases(repos: Repositories, household: ReturnType<typeof createHouseholdUseCases>) {
  return {
    async delete(ctx: UserContext, input: unknown): Promise<void> {
      const { confirmEmail } = parseOrThrow(deleteAccountInput, input);
      if (confirmEmail !== ctx.user.email.trim().toLowerCase()) {
        throw badRequest("Type your email address exactly to confirm", { confirmEmail: ["Type your email address exactly to confirm"] });
      }
      let purgeHouseholdId: string | null = null;
      const membership = await household.membershipOf(ctx);
      if (membership) {
        await household.leave(membership); // 409 for an owner who still has members
        // A household nobody else was ever in holds only your data: it goes too.
        const everyone = await repos.members.listAll(membership.householdId);
        if (everyone.every((m) => m.userId === ctx.userId)) purgeHouseholdId = membership.householdId;
      }
      await repos.accounts.erase(ctx.userId, { purgeHouseholdId });
    },
  };
}
