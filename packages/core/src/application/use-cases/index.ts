import type { Repositories } from "@wepaid/core/application/ports/repositories";
import { createExpenseUseCases } from "./expenses";
import { createFriendUseCases } from "./friends";
import { createHouseholdUseCases } from "./household";
import { createItemUseCases } from "./items";
import { createPersonalUseCases } from "./personal";
import { createSummaryUseCases } from "./summaries";

/** All use cases, bound to a set of repositories. Built once by the composition root. */
export function createUseCases(repos: Repositories) {
  return {
    expenses: createExpenseUseCases(repos),
    items: createItemUseCases(repos),
    household: createHouseholdUseCases(repos),
    personal: createPersonalUseCases(repos),
    friends: createFriendUseCases(repos),
    summaries: createSummaryUseCases(repos),
  };
}

export type UseCases = ReturnType<typeof createUseCases>;
