import { relations, sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { FRIENDSHIP_STATUSES, ITEM_CATEGORIES, MEMBER_ROLES, SPLIT_MODES } from "@wepaid/core/domain/constants";

const newId = () => crypto.randomUUID();
const now = () => new Date();

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now).$onUpdateFn(now),
};

// ---------------------------------------------------------------------------
// Better Auth tables. Property keys must match Better Auth's field names;
// SQL column names are free, so they follow snake_case like the rest.
// ---------------------------------------------------------------------------

export const user = sqliteTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
    image: text("image"),
    ...timestamps,
  },
  // Finding a friend by email compares lower(email): without this index it scans every user.
  (t) => [index("user_email_lower_idx").on(sql`lower(${t.email})`)],
);

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    ...timestamps,
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/**
 * Better Auth's rate-limit buckets (`rateLimit.storage: "database"`), so the limits hold across
 * serverless instances and restarts. One row per client IP + path; `key` must be unique, since the
 * limiter relies on a failed insert to detect a concurrent first request.
 */
export const rateLimit = sqliteTable(
  "rate_limit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull().unique(),
    count: integer("count").notNull(),
    /** Epoch milliseconds of the request that opened or last extended the window. */
    lastRequest: integer("last_request").notNull(),
  },
  (t) => [index("rate_limit_last_request_idx").on(t.lastRequest)],
);

// ---------------------------------------------------------------------------
// WePaid domain
// ---------------------------------------------------------------------------

export const households = sqliteTable("households", {
  id: text("id").primaryKey().$defaultFn(newId),
  name: text("name").notNull(),
  currency: text("currency").notNull().default("INR"),
  /**
   * IANA zone that decides "today" and "this month" for this household. The
   * server may run in UTC, so dates are never read off the machine's clock.
   */
  timeZone: text("time_zone").notNull().default("Asia/Kolkata"),
  inviteCode: text("invite_code").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

export const members = sqliteTable(
  "members",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: MEMBER_ROLES }).notNull().default("member"),
    displayName: text("display_name").notNull(),
    color: text("color").notNull(),
    joinedAt: integer("joined_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
    /** null = active. Set when a member is removed; their expenses stay. */
    leftAt: integer("left_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("members_household_user_uq").on(t.householdId, t.userId),
    index("members_user_idx").on(t.userId),
  ],
);

/**
 * The stretches of time someone was in the household. Joining opens a period,
 * leaving or being removed closes it, rejoining opens a new one — so time away
 * is never charged and history is never rewritten. Fair share counts a member
 * on an expense's date when any of their periods covers it. The owner can
 * correct the start of the first one ("member since").
 */
export const memberPeriods = sqliteTable(
  "member_periods",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    /** ISO date YYYY-MM-DD, inclusive. */
    startDate: text("start_date").notNull(),
    /** ISO date YYYY-MM-DD, inclusive (the day they left still counts). null = still a member. */
    endDate: text("end_date"),
  },
  (t) => [
    index("member_periods_member_idx").on(t.memberId, t.startDate),
    // At most one open period per member.
    uniqueIndex("member_periods_open_uq").on(t.memberId).where(sql`${t.endDate} is null`),
    check("member_periods_order", sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`),
  ],
);

export const items = sqliteTable(
  "items",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category", { enum: ITEM_CATEGORIES }).notNull(),
    emoji: text("emoji").notNull(),
    /** Optional, in minor units — feeds "cost of ownership". */
    purchasePriceMinor: integer("purchase_price_minor"),
    /** ISO date YYYY-MM-DD */
    purchaseDate: text("purchase_date"),
    isArchived: integer("is_archived", { mode: "boolean" }).notNull().default(false),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [index("items_household_idx").on(t.householdId)],
);

export const expenses = sqliteTable(
  "expenses",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    itemId: text("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "restrict" }),
    paidByMemberId: text("paid_by_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    /** Integer minor units (paise, cents). Never floats. */
    amountMinor: integer("amount_minor").notNull(),
    /** ISO date YYYY-MM-DD — text so month grouping is timezone-proof. */
    date: text("date").notNull(),
    label: text("label"),
    note: text("note"),
    createdByMemberId: text("created_by_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (t) => [
    index("expenses_household_date_idx").on(t.householdId, t.date),
    index("expenses_item_date_idx").on(t.itemId, t.date),
    index("expenses_paid_by_date_idx").on(t.paidByMemberId, t.date),
    check("expenses_amount_positive", sql`${t.amountMinor} > 0`),
  ],
);


/**
 * Who a household expense was actually for. No rows = everyone in the
 * household that day, which is what every expense recorded before this table
 * existed means — so there is nothing to backfill.
 */
export const expenseParticipants = sqliteTable(
  "expense_participants",
  {
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
  },
  (t) => [
    uniqueIndex("expense_participants_uq").on(t.expenseId, t.memberId),
    index("expense_participants_member_idx").on(t.memberId),
  ],
);


// ---------------------------------------------------------------------------
// Relations (for db.query.* with: {...})
// ---------------------------------------------------------------------------

export const householdsRelations = relations(households, ({ many }) => ({
  members: many(members),
  items: many(items),
  expenses: many(expenses),
}));

export const membersRelations = relations(members, ({ one, many }) => ({
  household: one(households, { fields: [members.householdId], references: [households.id] }),
  user: one(user, { fields: [members.userId], references: [user.id] }),
  periods: many(memberPeriods),
  expensesPaid: many(expenses, { relationName: "paidBy" }),
}));

export const memberPeriodsRelations = relations(memberPeriods, ({ one }) => ({
  member: one(members, { fields: [memberPeriods.memberId], references: [members.id] }),
}));

export const itemsRelations = relations(items, ({ one, many }) => ({
  household: one(households, { fields: [items.householdId], references: [households.id] }),
  expenses: many(expenses),
}));

export const expenseParticipantsRelations = relations(expenseParticipants, ({ one }) => ({
  expense: one(expenses, { fields: [expenseParticipants.expenseId], references: [expenses.id] }),
  member: one(members, { fields: [expenseParticipants.memberId], references: [members.id] }),
}));

export const expensesRelations = relations(expenses, ({ one, many }) => ({
  participants: many(expenseParticipants),
  household: one(households, { fields: [expenses.householdId], references: [households.id] }),
  item: one(items, { fields: [expenses.itemId], references: [items.id] }),
  paidBy: one(members, {
    fields: [expenses.paidByMemberId],
    references: [members.id],
    relationName: "paidBy",
  }),
  createdBy: one(members, {
    fields: [expenses.createdByMemberId],
    references: [members.id],
    relationName: "createdBy",
  }),
}));

// ---------------------------------------------------------------------------
// Personal spending — private to a user, independent of any household.
// ---------------------------------------------------------------------------

export const personalProfiles = sqliteTable("personal_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  currency: text("currency").notNull().default("INR"),
  /** Overall monthly budget in minor units; null = not set. */
  monthlyBudgetMinor: integer("monthly_budget_minor"),
  /** The person's own time zone (from their device), for "today" when they are in no household. */
  timeZone: text("time_zone"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

export const personalCategories = sqliteTable(
  "personal_categories",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    emoji: text("emoji").notNull(),
    /** Per-category monthly budget in minor units; null = none. */
    monthlyBudgetMinor: integer("monthly_budget_minor"),
    sortOrder: integer("sort_order").notNull().default(0),
    isArchived: integer("is_archived", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [index("personal_categories_user_idx").on(t.userId)],
);

export const personalExpenses = sqliteTable(
  "personal_expenses",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => personalCategories.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(),
    /** ISO date YYYY-MM-DD */
    date: text("date").notNull(),
    label: text("label"),
    note: text("note"),
    ...timestamps,
  },
  (t) => [
    index("personal_expenses_user_date_idx").on(t.userId, t.date),
    index("personal_expenses_category_date_idx").on(t.categoryId, t.date),
    check("personal_expenses_amount_positive", sql`${t.amountMinor} > 0`),
  ],
);

export const personalCategoriesRelations = relations(personalCategories, ({ many }) => ({
  expenses: many(personalExpenses),
}));

export const personalExpensesRelations = relations(personalExpenses, ({ one }) => ({
  category: one(personalCategories, { fields: [personalExpenses.categoryId], references: [personalCategories.id] }),
}));


// ---------------------------------------------------------------------------
// Friends & shared expenses — attached to users, not households, so they
// survive joining or leaving one. A shared expense is visible only to the
// people on it; it never reaches household totals.
// ---------------------------------------------------------------------------

export const friendships = sqliteTable(
  "friendships",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    /** Sorted pair: userAId < userBId. One row per pair, whichever way it was asked. */
    userAId: text("user_a_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    userBId: text("user_b_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    requestedByUserId: text("requested_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status", { enum: FRIENDSHIP_STATUSES }).notNull().default("pending"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
    respondedAt: integer("responded_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("friendships_pair_uq").on(t.userAId, t.userBId),
    index("friendships_user_b_idx").on(t.userBId),
    check("friendships_ordered_pair", sql`${t.userAId} < ${t.userBId}`),
  ],
);

export const friendGroups = sqliteTable(
  "friend_groups",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    name: text("name").notNull(),
    emoji: text("emoji").notNull(),
    currency: text("currency").notNull().default("INR"),
    /**
     * Who made it, for the record only (no rule depends on it). `set null`, never `cascade`: removing
     * the creator's user row must not delete the group, and with it everyone's shared expenses.
     */
    createdByUserId: text("created_by_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [index("friend_groups_creator_idx").on(t.createdByUserId)],
);

export const friendGroupMembers = sqliteTable(
  "friend_group_members",
  {
    groupId: text("group_id")
      .notNull()
      .references(() => friendGroups.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    joinedAt: integer("joined_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [
    uniqueIndex("friend_group_members_uq").on(t.groupId, t.userId),
    index("friend_group_members_user_idx").on(t.userId),
  ],
);

export const sharedExpenses = sqliteTable(
  "shared_expenses",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    /** null = ad-hoc: the participants are whoever has a share row. */
    groupId: text("group_id").references(() => friendGroups.id, { onDelete: "cascade" }),
    paidByUserId: text("paid_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull().default("INR"),
    /** ISO date YYYY-MM-DD */
    date: text("date").notNull(),
    label: text("label"),
    note: text("note"),
    splitMode: text("split_mode", { enum: SPLIT_MODES }).notNull().default("equal"),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (t) => [
    index("shared_expenses_group_date_idx").on(t.groupId, t.date),
    index("shared_expenses_paid_by_date_idx").on(t.paidByUserId, t.date),
    check("shared_expenses_amount_positive", sql`${t.amountMinor} > 0`),
  ],
);

/** One row per participant. The rows of an expense always sum to its amount. */
export const sharedExpenseShares = sqliteTable(
  "shared_expense_shares",
  {
    expenseId: text("expense_id")
      .notNull()
      .references(() => sharedExpenses.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    shareMinor: integer("share_minor").notNull(),
  },
  (t) => [
    uniqueIndex("shared_expense_shares_uq").on(t.expenseId, t.userId),
    index("shared_expense_shares_user_idx").on(t.userId),
    check("shared_expense_shares_non_negative", sql`${t.shareMinor} >= 0`),
  ],
);

/** A payment from one person to another that pays a balance down. */
export const settlements = sqliteTable(
  "settlements",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    groupId: text("group_id").references(() => friendGroups.id, { onDelete: "cascade" }),
    fromUserId: text("from_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    toUserId: text("to_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull().default("INR"),
    date: text("date").notNull(),
    note: text("note"),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [
    index("settlements_from_idx").on(t.fromUserId, t.date),
    index("settlements_to_idx").on(t.toUserId, t.date),
    // Group balances, group pages and deleting a group all look settlements up by group.
    index("settlements_group_idx").on(t.groupId),
    check("settlements_amount_positive", sql`${t.amountMinor} > 0`),
    check("settlements_distinct_parties", sql`${t.fromUserId} <> ${t.toUserId}`),
  ],
);

export const friendGroupsRelations = relations(friendGroups, ({ many }) => ({
  members: many(friendGroupMembers),
  expenses: many(sharedExpenses),
}));

export const friendGroupMembersRelations = relations(friendGroupMembers, ({ one }) => ({
  group: one(friendGroups, { fields: [friendGroupMembers.groupId], references: [friendGroups.id] }),
  user: one(user, { fields: [friendGroupMembers.userId], references: [user.id] }),
}));

export const sharedExpensesRelations = relations(sharedExpenses, ({ one, many }) => ({
  group: one(friendGroups, { fields: [sharedExpenses.groupId], references: [friendGroups.id] }),
  paidBy: one(user, { fields: [sharedExpenses.paidByUserId], references: [user.id] }),
  shares: many(sharedExpenseShares),
}));

export const sharedExpenseSharesRelations = relations(sharedExpenseShares, ({ one }) => ({
  expense: one(sharedExpenses, { fields: [sharedExpenseShares.expenseId], references: [sharedExpenses.id] }),
  user: one(user, { fields: [sharedExpenseShares.userId], references: [user.id] }),
}));
