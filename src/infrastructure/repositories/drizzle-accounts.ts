import "server-only";

import { eq, inArray, or } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { FORMER_MEMBER_NAME, type AccountRepository } from "@wepaid/core/application/ports/accounts";
import { db, schema } from "@/infrastructure/db/client";

export const drizzleAccounts: AccountRepository = {
  async erase(userId, { purgeHouseholdId }) {
    const [person] = await db.select({ email: schema.user.email }).from(schema.user).where(eq(schema.user.id, userId));
    if (!person) return;

    const purge = purgeHouseholdId
      ? (() => {
          const expenseIds = db.select({ id: schema.expenses.id }).from(schema.expenses).where(eq(schema.expenses.householdId, purgeHouseholdId));
          const memberIds = db.select({ id: schema.members.id }).from(schema.members).where(eq(schema.members.householdId, purgeHouseholdId));
          // Children first: expenses and their participants hold `restrict` keys on items and members.
          return [
            db.delete(schema.expenseParticipants).where(inArray(schema.expenseParticipants.expenseId, expenseIds)),
            db.delete(schema.expenses).where(eq(schema.expenses.householdId, purgeHouseholdId)),
            db.delete(schema.items).where(eq(schema.items.householdId, purgeHouseholdId)),
            db.delete(schema.memberPeriods).where(inArray(schema.memberPeriods.memberId, memberIds)),
            db.delete(schema.members).where(eq(schema.members.householdId, purgeHouseholdId)),
            db.delete(schema.households).where(eq(schema.households.id, purgeHouseholdId)),
          ];
        })()
      : [];

    const statements: BatchItem<"sqlite">[] = [
      ...purge,
      // Their own ledger.
      db.delete(schema.personalExpenses).where(eq(schema.personalExpenses.userId, userId)),
      db.delete(schema.personalCategories).where(eq(schema.personalCategories.userId, userId)),
      db.delete(schema.personalProfiles).where(eq(schema.personalProfiles.userId, userId)),
      // Friendships and requests either way; shared expenses and settlements stay for the other people.
      db.delete(schema.friendships).where(or(eq(schema.friendships.userAId, userId), eq(schema.friendships.userBId, userId))),
      // How others see them in a household they were in.
      db.update(schema.members).set({ displayName: FORMER_MEMBER_NAME }).where(eq(schema.members.userId, userId)),
      // No way back in, and nothing that identifies them.
      db.delete(schema.session).where(eq(schema.session.userId, userId)),
      db.delete(schema.account).where(eq(schema.account.userId, userId)),
      db.delete(schema.verification).where(eq(schema.verification.identifier, person.email)),
      db
        .update(schema.user)
        .set({ name: FORMER_MEMBER_NAME, email: `deleted-${userId}@deleted.invalid`, image: null, emailVerified: false, updatedAt: new Date() })
        .where(eq(schema.user.id, userId)),
    ];
    await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
  },
};
