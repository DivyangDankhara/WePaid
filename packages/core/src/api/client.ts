/**
 * Typed client for the WePaid HTTP API (docs/api.md). One method per
 * endpoint; inputs are the same shapes the server validates with
 * `@/application/validation`, so a form can run the zod schema locally first.
 *
 *   const api = createApi({ baseUrl: "https://…", tokens: secureStore });
 *   await api.auth.signIn({ email, password });   // stores the bearer token
 *   const me = await api.me();
 */
import type {
  CategoryInput,
  ExpenseInput,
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
} from "@wepaid/core/application/dto";
import { createHttp, type HttpConfig } from "./http";
import type {
  ApiDashboard,
  ApiExpense,
  ApiExpenseDetail,
  ApiExpenseRow,
  ApiPersonalExpenseRow,
  ApiSharedExpenseRow,
  ApiHousehold,
  ApiItem,
  ApiItemSummary,
  ApiMe,
  ApiMember,
  ApiMemberPublic,
  ApiMeta,
  ApiPeople,
  ApiPersonalCategory,
  ApiPersonalExpense,
  ApiPersonalProfile,
  ApiPersonalSummary,
  ApiBalances,
  ApiFriendsOverview,
  ApiFriendLedger,
  ApiGroup,
  ApiGroupRow,
  ApiGroupView,
  ApiParticipant,
  ApiSettlement,
  ApiSettlementWithRefs,
  ApiSharedExpense,
  ApiUser,
  Page,
} from "./types";

export type { TokenStore } from "./http";
export { ApiClientError, memoryTokenStore } from "./http";
export type * from "./types";

type ListQuery = { limit?: number; offset?: number };
export type ExpenseListQuery = ListQuery & { item?: string; member?: string; month?: string; year?: string; label?: string; q?: string };
export type PersonalExpenseListQuery = ListQuery & { category?: string; month?: string; q?: string };
export type SharedExpenseListQuery = ListQuery & { group?: string; with?: string; month?: string; q?: string };

/** Ids go into paths: encode them, so an id can never change which endpoint is called. */
const enc = encodeURIComponent;

export function createApi(config: HttpConfig) {
  const http = createHttp(config);
  const page = async <T>(path: string, query: Record<string, string | number | undefined>): Promise<Page<T>> => {
    const { data, headers } = await http.get<T[]>(path, query);
    return { data, hasMore: headers.get("x-has-more") === "1" };
  };

  return {
    /** Better Auth endpoints — the token is captured from `set-auth-token` automatically. */
    auth: {
      signUp: (input: SignUpInput) => http.post<{ user: ApiUser }>("/api/auth/sign-up/email", input, true).then((r) => r.data),
      signIn: (input: SignInInput) => http.post<{ user: ApiUser }>("/api/auth/sign-in/email", input, true).then((r) => r.data),
      session: () => http.get<{ user: ApiUser } | null>("/api/auth/get-session").then((r) => r.data),
      async signOut() {
        try {
          await http.post("/api/auth/sign-out");
        } finally {
          await config.tokens.set(null);
        }
      },
      changePassword: (currentPassword: string, newPassword: string) =>
        http.post("/api/auth/change-password", { currentPassword, newPassword, revokeOtherSessions: true }).then(() => undefined),
      updateName: (name: string) => http.post<{ status: boolean }>("/api/auth/update-user", { name }).then((r) => r.data),
      /** Where this account is signed in (a session lasts a year from its last use). */
      sessions: () =>
        http
          .get<{ id: string; token: string; userAgent: string | null; createdAt: string; updatedAt: string; expiresAt: string }[]>("/api/auth/list-sessions")
          .then((r) => r.data),
      /** Sign one device out. */
      revokeSession: (token: string) => http.post<{ status: boolean }>("/api/auth/revoke-session", { token }).then((r) => r.data),
      /** Sign out everywhere except this device. */
      revokeOtherSessions: () => http.post<{ status: boolean }>("/api/auth/revoke-other-sessions").then((r) => r.data),
    },

    /** No-auth reference data: currencies, time zones, categories, emoji, colours. */
    meta: () => http.get<ApiMeta>("/api/v1/meta", undefined, true).then((r) => r.data),
    health: () => http.get<{ ok: boolean; database?: boolean; schema?: boolean; config?: boolean }>("/api/health", undefined, true).then((r) => r.data),

    /** First call after sign-in. `membership === null` ⇒ onboarding. */
    me: () => http.get<ApiMe>("/api/v1/me").then((r) => r.data),
    /** Delete the signed-in account (typing its email confirms). The token stops working; sign out locally after. */
    deleteAccount: (confirmEmail: string) => http.request<void>("/api/v1/me", { method: "DELETE", body: { confirmEmail } }).then(() => undefined),

    household: {
      get: () =>
        http.get<{ household: ApiHousehold; me: ApiMember; members: ApiMemberPublic[] }>("/api/v1/household").then((r) => r.data),
      create: (input: HouseholdInput) =>
        http.post<{ household: ApiHousehold; member: ApiMember }>("/api/v1/household", input).then((r) => r.data),
      update: (input: HouseholdInput) => http.patch<ApiHousehold>("/api/v1/household", input).then((r) => r.data),
      /** Currency codes `update` accepts now: all of them until amounts exist, then only those with the same decimals. */
      allowedCurrencies: () => http.get<string[]>("/api/v1/household/allowed-currencies").then((r) => r.data),
      join: (code: string) =>
        http.post<{ household: ApiHousehold; member: ApiMember }>("/api/v1/household/join", { code }).then((r) => r.data),
      regenerateInviteCode: () => http.post<{ code: string }>("/api/v1/household/invite-code").then((r) => r.data.code),
      /**
       * Leave the household. When you are the last member out, the invite code
       * rotates and the new one comes back so you can rejoin; otherwise nothing.
       */
      leave: () => http.post<{ inviteCode: string } | undefined>("/api/v1/household/leave").then((r) => r.data ?? null),
      members: (includeFormer = false) =>
        http
          .get<ApiMemberPublic[]>("/api/v1/household/members", { includeFormer: includeFormer ? 1 : undefined })
          .then((r) => r.data),
      myMember: () => http.get<ApiMember>("/api/v1/household/members/me").then((r) => r.data),
      updateProfile: (input: ProfileInput) => http.patch<ApiMember>("/api/v1/household/members/me", input).then((r) => r.data),
      removeMember: (id: string) => http.del(`/api/v1/household/members/${enc(id)}`),
      transferOwnership: (id: string) => http.post(`/api/v1/household/members/${enc(id)}/transfer-ownership`).then(() => undefined),
      /** Owner only: correct when a member's first stay began (`YYYY-MM-DD`). */
      setMemberSince: (id: string, memberSince: string) =>
        http.patch(`/api/v1/household/members/${enc(id)}/member-since`, { memberSince }).then(() => undefined),
    },

    items: {
      list: (includeArchived = false) =>
        http.get<ApiItem[]>("/api/v1/items", { includeArchived: includeArchived ? 1 : undefined }).then((r) => r.data),
      get: (id: string) => http.get<ApiItem>(`/api/v1/items/${enc(id)}`).then((r) => r.data),
      create: (input: ItemInput) => http.post<ApiItem>("/api/v1/items", input).then((r) => r.data),
      update: (id: string, input: ItemInput) => http.patch<ApiItem>(`/api/v1/items/${enc(id)}`, input).then((r) => r.data),
      delete: (id: string) => http.del(`/api/v1/items/${enc(id)}`),
      setArchived: (id: string, archived: boolean) =>
        http.post<ApiItem>(`/api/v1/items/${enc(id)}/archive`, { archived }).then((r) => r.data),
      summary: (id: string, month?: string) => http.get<ApiItemSummary>(`/api/v1/items/${enc(id)}/summary`, { month }).then((r) => r.data),
    },

    expenses: {
      list: (query: ExpenseListQuery = {}) => page<ApiExpense>("/api/v1/expenses", query),
      /** The row and `participantMemberIds`, without the joined item/payer the list adds. */
      get: (id: string) => http.get<ApiExpenseDetail>(`/api/v1/expenses/${enc(id)}`).then((r) => r.data),
      create: (input: ExpenseInput) => http.post<ApiExpenseRow>("/api/v1/expenses", input).then((r) => r.data),
      update: (id: string, input: ExpenseInput) => http.patch<ApiExpenseRow>(`/api/v1/expenses/${enc(id)}`, input).then((r) => r.data),
      delete: (id: string) => http.del(`/api/v1/expenses/${enc(id)}`),
      labels: () => http.get<{ byItem: Record<string, string[]>; all: string[] }>("/api/v1/labels").then((r) => r.data),
    },

    summaries: {
      dashboard: (month?: string) => http.get<ApiDashboard>("/api/v1/summary", { month }).then((r) => r.data),
      people: (range: "month" | "year" | "all" = "month") => http.get<ApiPeople>("/api/v1/people", { range }).then((r) => r.data),
    },

    /**
     * Friends, groups and shared expenses. Independent of any household: a
     * shared expense is visible only to the people on it.
     */
    friends: {
      /** Balances, friends, pending requests and groups in one call. */
      overview: () => http.get<ApiFriendsOverview>("/api/v1/friends").then((r) => r.data),
      /** Who you may put on an expense: accepted friends + household members. */
      participants: () => http.get<ApiParticipant[]>("/api/v1/friends/participants").then((r) => r.data),
      request: (input: FriendRequestInput) =>
        http.post<{ status: "sent" | "accepted" }>("/api/v1/friends", input).then((r) => r.data),
      respond: (friendshipId: string, accept: boolean) =>
        http.post(`/api/v1/friends/requests/${enc(friendshipId)}`, { accept }).then(() => undefined),
      remove: (friendshipId: string) => http.del(`/api/v1/friends/requests/${enc(friendshipId)}`),
      /** One person's shared history and the balance with them. */
      /** One person's shared history (paged: `limit` 1–500, default 50) and your per-currency balance with them. */
      ledger: (userId: string, query: ListQuery = {}) =>
        http.get<ApiFriendLedger>(`/api/v1/friends/${enc(userId)}`, query).then((r) => r.data),
      balances: () =>
        http.get<ApiBalances>("/api/v1/balances").then((r) => r.data),
    },

    groups: {
      list: () => http.get<ApiGroup[]>("/api/v1/groups").then((r) => r.data),
      get: (id: string, query: ListQuery = {}) => http.get<ApiGroupView>(`/api/v1/groups/${enc(id)}`, query).then((r) => r.data),
      create: (input: GroupInput) => http.post<ApiGroupRow>("/api/v1/groups", input).then((r) => r.data),
      update: (id: string, input: GroupInput) => http.patch<ApiGroupRow>(`/api/v1/groups/${enc(id)}`, input).then((r) => r.data),
      delete: (id: string) => http.del(`/api/v1/groups/${enc(id)}`),
    },

    shared: {
      list: (query: SharedExpenseListQuery = {}) => page<ApiSharedExpense>("/api/v1/shared", query),
      get: (id: string) => http.get<ApiSharedExpense>(`/api/v1/shared/${enc(id)}`).then((r) => r.data),
      create: (input: SharedExpenseInput) => http.post<ApiSharedExpenseRow>("/api/v1/shared", input).then((r) => r.data),
      update: (id: string, input: SharedExpenseInput) => http.patch<ApiSharedExpenseRow>(`/api/v1/shared/${enc(id)}`, input).then((r) => r.data),
      delete: (id: string) => http.del(`/api/v1/shared/${enc(id)}`),
      settle: (input: SettlementInput) => http.post<ApiSettlement>("/api/v1/settlements", input).then((r) => r.data),
      settlements: (query: ListQuery & { with?: string; group?: string } = {}) =>
        page<ApiSettlementWithRefs>("/api/v1/settlements", query),
      deleteSettlement: (id: string) => http.del(`/api/v1/settlements/${enc(id)}`),
    },

    /** Personal ledger — works with or without a household. */
    personal: {
      profile: () => http.get<ApiPersonalProfile>("/api/v1/me/profile").then((r) => r.data),
      updateBudget: (input: PersonalBudgetInput) => http.patch<ApiPersonalProfile>("/api/v1/me/profile", input).then((r) => r.data),
      summary: (month?: string) => http.get<ApiPersonalSummary>("/api/v1/me/summary", { month }).then((r) => r.data),
      categories: {
        list: (includeArchived = false) =>
          http
            .get<ApiPersonalCategory[]>("/api/v1/me/categories", { includeArchived: includeArchived ? 1 : undefined })
            .then((r) => r.data),
        create: (input: CategoryInput) => http.post<ApiPersonalCategory>("/api/v1/me/categories", input).then((r) => r.data),
        update: (id: string, input: CategoryInput) =>
          http.patch<ApiPersonalCategory>(`/api/v1/me/categories/${enc(id)}`, input).then((r) => r.data),
        delete: (id: string) => http.del(`/api/v1/me/categories/${enc(id)}`),
        setArchived: (id: string, archived: boolean) =>
          http.post<ApiPersonalCategory>(`/api/v1/me/categories/${enc(id)}/archive`, { archived }).then((r) => r.data),
      },
      expenses: {
        list: (query: PersonalExpenseListQuery = {}) => page<ApiPersonalExpense>("/api/v1/me/expenses", query),
        get: (id: string) => http.get<ApiPersonalExpense>(`/api/v1/me/expenses/${enc(id)}`).then((r) => r.data),
        create: (input: PersonalExpenseInput) => http.post<ApiPersonalExpenseRow>("/api/v1/me/expenses", input).then((r) => r.data),
        update: (id: string, input: PersonalExpenseInput) =>
          http.patch<ApiPersonalExpenseRow>(`/api/v1/me/expenses/${enc(id)}`, input).then((r) => r.data),
        delete: (id: string) => http.del(`/api/v1/me/expenses/${enc(id)}`),
        labels: () => http.get<Record<string, string[]>>("/api/v1/me/labels").then((r) => r.data),
      },
    },
  };
}

export type Api = ReturnType<typeof createApi>;
