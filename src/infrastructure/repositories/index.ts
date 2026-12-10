import type { Repositories } from "@wepaid/core/application/ports/repositories";
import { drizzleAccounts } from "./drizzle-accounts";
import { drizzleExpenses } from "./drizzle-expenses";
import { drizzleFriends } from "./drizzle-friends";
import { drizzleHouseholds, drizzleMembers } from "./drizzle-household";
import { drizzleItems } from "./drizzle-items";
import { drizzleLimits } from "./drizzle-limits";
import { drizzlePersonal } from "./drizzle-personal";

/** The SQLite/Drizzle implementation of every port. */
export const drizzleRepositories: Repositories = {
  households: drizzleHouseholds,
  members: drizzleMembers,
  items: drizzleItems,
  expenses: drizzleExpenses,
  personal: drizzlePersonal,
  friends: drizzleFriends,
  accounts: drizzleAccounts,
  limits: drizzleLimits,
};
