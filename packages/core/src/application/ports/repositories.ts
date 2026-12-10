/**
 * Ports: what the application needs from persistence, expressed in domain terms.
 * One file per area (household, items, expenses, personal, friends); this barrel
 * re-exports them and defines the bundle use cases receive. Implemented in
 * src/infrastructure/repositories (Drizzle/SQLite). Use cases depend only on
 * these interfaces, never on a database.
 */
import type { AccountRepository } from "./accounts";
import type { ExpenseRepository } from "./expenses";
import type { FriendRepository } from "./friends";
import type { HouseholdRepository, MemberRepository } from "./household";
import type { ItemRepository } from "./items";
import type { AttemptLimiter } from "./limits";
import type { PersonalRepository } from "./personal";

export type * from "./accounts";
export type * from "./expenses";
export type * from "./friends";
export type * from "./household";
export type * from "./items";
export type * from "./limits";
export type * from "./personal";

/** Everything a use case can depend on. Built once in the composition root. */
export interface Repositories {
  households: HouseholdRepository;
  members: MemberRepository;
  items: ItemRepository;
  expenses: ExpenseRepository;
  personal: PersonalRepository;
  friends: FriendRepository;
  accounts: AccountRepository;
  limits: AttemptLimiter;
}
