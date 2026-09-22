import { relations, sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { ITEM_CATEGORIES, MEMBER_ROLES } from "@/domain/constants";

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

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  ...timestamps,
});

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

// ---------------------------------------------------------------------------
// Sharehold domain
// ---------------------------------------------------------------------------

export const households = sqliteTable("households", {
  id: text("id").primaryKey().$defaultFn(newId),
  name: text("name").notNull(),
  currency: text("currency").notNull().default("INR"),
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

export type Household = typeof households.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Item = typeof items.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type NewExpense = typeof expenses.$inferInsert;
export type NewItem = typeof items.$inferInsert;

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
  expensesPaid: many(expenses, { relationName: "paidBy" }),
}));

export const itemsRelations = relations(items, ({ one, many }) => ({
  household: one(households, { fields: [items.householdId], references: [households.id] }),
  expenses: many(expenses),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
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

export type PersonalProfile = typeof personalProfiles.$inferSelect;
export type PersonalCategory = typeof personalCategories.$inferSelect;
export type PersonalExpense = typeof personalExpenses.$inferSelect;
