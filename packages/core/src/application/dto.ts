/**
 * Read-model and input types that clients (web screens, mobile app) may
 * import. Type-only — importing this file pulls in no server code.
 */
export type {
  DashboardSummary,
  ItemSummary,
  ItemsOverview,
  MemberSummary,
  PeopleRange,
  PeopleSummary,
  PeopleTotals,
  PersonalSummary,
} from "@wepaid/core/application/use-cases/summaries";
export type { PersonalContext } from "@wepaid/core/application/use-cases/personal";
export type {
  BalancesSummary,
  CurrencyAmount,
  CurrencyTotals,
  FriendLedger,
  FriendsOverview,
  FriendWithBalance,
  GroupView,
} from "@wepaid/core/application/use-cases/friends";
export type {
  GroupWithMembers,
  Participant,
  PendingRequest,
  SettlementWithRefs,
  SharedExpenseFilters,
  SharedExpenseWithRefs,
} from "@wepaid/core/application/ports/repositories";
export type { ExpenseFilters, ExpenseWithRefs, PersonalExpenseFilters, PersonalExpenseWithCategory } from "@wepaid/core/application/ports/repositories";
export type { MemberContext, UserContext } from "@wepaid/core/application/context";
export type {
  ActionResult,
  CategoryInput,
  ExpenseInput,
  FieldErrors,
  FriendRequestInput,
  GroupInput,
  HouseholdInput,
  ItemInput,
  PersonalBudgetInput,
  PersonalExpenseInput,
  ProfileInput,
  SettlementInput,
  SharedExpenseInput,
  SignInInput,
  SignUpInput,
} from "@wepaid/core/application/validation";
