/**
 * Wire-level shapes. The server serializes with `Response.json`, so every
 * `Date` in a domain entity arrives as an ISO-8601 string. `Serialized<T>`
 * applies that transformation to the shared types so the client stays in
 * sync with the domain without re-declaring it.
 */
import type {
  Expense,
  FriendGroup,
  Household,
  Item,
  Member,
  PersonalCategory,
  PersonalExpense,
  PersonalProfile,
  Settlement,
} from "@wepaid/core/domain/entities";
import type {
  BalancesSummary,
  DashboardSummary,
  FriendLedger,
  FriendsOverview,
  GroupView,
  ItemSummary,
  ItemsOverview,
  Participant,
  PeopleSummary,
  PersonalSummary,
  SettlementWithRefs,
  SharedExpenseWithRefs,
} from "@wepaid/core/application/dto";

export type Serialized<T> = T extends Date
  ? string
  : T extends Array<infer U>
    ? Serialized<U>[]
    : T extends object
      ? { [K in keyof T]: Serialized<T[K]> }
      : T;

export type ApiUser = { id: string; name: string; email: string };
export type ApiHousehold = Serialized<Household>;
export type ApiMember = Serialized<Member>;
export type ApiItem = Serialized<Item>;
export type ApiExpense = Serialized<Expense> & {
  item: Pick<ApiItem, "id" | "name" | "emoji">;
  paidBy: Pick<ApiMember, "id" | "displayName" | "color">;
  /** Who it was for. Empty = the whole household. */
  participants: { memberId: string; displayName: string; color: string }[];
};
export type ApiMemberPublic = Pick<ApiMember, "id" | "displayName" | "color" | "role" | "joinedAt" | "leftAt"> & { isMe: boolean };

export type ApiPersonalProfile = Serialized<PersonalProfile>;
export type ApiPersonalCategory = Serialized<PersonalCategory>;
export type ApiPersonalExpense = Serialized<PersonalExpense> & {
  category: Pick<ApiPersonalCategory, "id" | "name" | "emoji">;
};

export type ApiMe = {
  user: ApiUser;
  membership: { member: ApiMember; household: ApiHousehold } | null;
  personal: ApiPersonalProfile;
};

export type ApiDashboard = Serialized<DashboardSummary>;
export type ApiItemSummary = Serialized<ItemSummary>;
export type ApiItemsOverview = Serialized<ItemsOverview>;
export type ApiPeople = Serialized<PeopleSummary>;
export type ApiPersonalSummary = Serialized<PersonalSummary>;

// --- Friends & shared expenses ---------------------------------------------------

export type ApiParticipant = Participant;
export type ApiFriendsOverview = Serialized<FriendsOverview>;
export type ApiFriendLedger = Serialized<FriendLedger>;
export type ApiGroup = Serialized<FriendGroup> & { members: ApiParticipant[] };
export type ApiSharedExpense = Serialized<SharedExpenseWithRefs>;
export type ApiSettlement = Serialized<Settlement>;
/** Balances are per currency — never a single netted figure. */
export type ApiGroupView = Serialized<GroupView>;
export type ApiBalances = Serialized<BalancesSummary>;
export type ApiSettlementWithRefs = Serialized<SettlementWithRefs>;

export type ApiErrorBody = {
  error: { code: string; message: string; fieldErrors?: Record<string, string[]> };
};

/** A list response plus the pagination flag from the `X-Has-More` header. */
export type Page<T> = { data: T[]; hasMore: boolean };
