/**
 * Seeds a demo household so every screen has realistic data on first run.
 *
 *   npm run db:seed            # creates the demo (refuses if it already exists)
 *   npm run db:seed -- --fresh # deletes the demo household + users first
 *
 * With NODE_ENV=production it refuses unless you add --force: the demo
 * accounts have a published password. --fresh only ever deletes records that
 * belong to demo users alone; if a real user shares anything with a demo
 * account (a household, a shared expense, a group, a settlement) it stops and
 * says what, rather than tearing a hole in that user's data.
 */
import "dotenv/config";
import { eq, inArray, or } from "drizzle-orm";
import { databaseUrl, db, schema } from "../src/infrastructure/db/client";
import { runMigrations } from "../src/infrastructure/db/migrate";
import { auth } from "../src/infrastructure/auth/better-auth";
import { DEFAULT_PERSONAL_CATEGORIES, MEMBER_COLORS } from "@wepaid/core/domain/constants";
import { generateInviteCode } from "@wepaid/core/domain/ids";
import { lastNMonthKeys, monthRange, todayISO } from "@wepaid/core/domain/dates";
import { splitEquallyBy } from "@wepaid/core/domain/split";

const PASSWORD = "wepaid-demo";
const USERS = [
  { name: "Alex Sharma", email: "alex@demo.local" },
  { name: "Sam Sharma", email: "sam@demo.local" },
  { name: "Priya Sharma", email: "priya@demo.local" },
];
/** Friends outside the household — the people the shared ledger exists for. */
const FRIENDS = [
  { name: "Rahul Nair", email: "rahul@demo.local" },
  { name: "Meera Iyer", email: "meera@demo.local" },
];

// Small deterministic PRNG so the demo looks the same every time.
let seed = 20260921;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
const between = (lo: number, hi: number) => Math.round(lo + rand() * (hi - lo));
const rupees = (n: number) => n * 100;

type Plan = {
  name: string;
  emoji: string;
  category: "vehicle" | "appliance" | "space" | "other";
  purchasePrice?: number;
  purchaseDate?: string;
  notes?: string;
  /** label → [per-month count range, amount range in rupees] */
  recurring: Record<string, [[number, number], [number, number]]>;
  /** one-off expenses: [label, rupees, monthsAgo] */
  oneOffs?: [string, number, number][];
};

const PLANS: Plan[] = [
  {
    name: "Car",
    emoji: "🚗",
    category: "vehicle",
    purchasePrice: rupees(785000),
    purchaseDate: "2023-11-14",
    notes: "MH 12 · Baleno Zeta",
    recurring: { Fuel: [[2, 4], [1800, 3200]], Parking: [[0, 2], [40, 150]], Toll: [[0, 1], [95, 380]] },
    oneOffs: [["Insurance", 18450, 9], ["Service", 6200, 7], ["Repair", 4300, 3], ["Cleaning", 600, 1]],
  },
  {
    name: "Bike",
    emoji: "🏍️",
    category: "vehicle",
    purchasePrice: rupees(112000),
    purchaseDate: "2025-02-02",
    recurring: { Fuel: [[1, 3], [350, 700]] },
    oneOffs: [["Service", 1400, 8], ["Insurance", 2100, 5], ["Accessories", 900, 2]],
  },
  {
    name: "Kitchen",
    emoji: "🍳",
    category: "space",
    recurring: { Groceries: [[4, 7], [600, 2400]], Gas: [[0, 1], [1050, 1150]] },
    oneOffs: [["Utensils", 2300, 6], ["Repair", 1500, 4]],
  },
  {
    name: "Geyser",
    emoji: "🚿",
    category: "appliance",
    purchasePrice: rupees(14500),
    purchaseDate: "2024-10-20",
    recurring: {},
    oneOffs: [["Repair", 1800, 10], ["Service", 650, 4], ["Parts", 1200, 4]],
  },
  {
    name: "Washing machine",
    emoji: "🫧",
    category: "appliance",
    purchasePrice: rupees(32990),
    purchaseDate: "2022-06-05",
    recurring: { Consumables: [[0, 2], [250, 700]] },
    oneOffs: [["Service", 900, 11], ["Repair", 3400, 2]],
  },
];

/**
 * Deletes the demo users and everything that belongs to them alone, in one
 * transaction. Returns the reasons it refused instead, when something is
 * shared with a real (non-demo) user.
 */
async function wipeDemo(demoIds: string[]): Promise<string[]> {
  const demo = new Set(demoIds);
  const real = (ids: Iterable<string>) => [...ids].some((id) => !demo.has(id));
  const problems: string[] = [];

  // Households: wiped only when everyone who was ever in them is a demo user.
  const memberships = await db.query.members.findMany({ where: inArray(schema.members.userId, demoIds) });
  const householdIds = [...new Set(memberships.map((m) => m.householdId))];
  const everyone = householdIds.length ? await db.query.members.findMany({ where: inArray(schema.members.householdId, householdIds) }) : [];
  for (const h of householdIds) {
    if (real(everyone.filter((m) => m.householdId === h).map((m) => m.userId))) problems.push(`household ${h} has non-demo members`);
  }

  // Shared expenses: paid by or split with a demo user; wiped only when every person on them is one.
  const shareRows = await db
    .select({ expenseId: schema.sharedExpenseShares.expenseId })
    .from(schema.sharedExpenseShares)
    .where(inArray(schema.sharedExpenseShares.userId, demoIds));
  const paidRows = await db
    .select({ id: schema.sharedExpenses.id })
    .from(schema.sharedExpenses)
    .where(inArray(schema.sharedExpenses.paidByUserId, demoIds));
  const sharedIds = [...new Set([...shareRows.map((r) => r.expenseId), ...paidRows.map((r) => r.id)])];
  if (sharedIds.length) {
    const expenses = await db.select().from(schema.sharedExpenses).where(inArray(schema.sharedExpenses.id, sharedIds));
    const shares = await db.select().from(schema.sharedExpenseShares).where(inArray(schema.sharedExpenseShares.expenseId, sharedIds));
    for (const e of expenses) {
      const people = [e.paidByUserId, e.createdByUserId, ...shares.filter((x) => x.expenseId === e.id).map((x) => x.userId)];
      if (real(people)) problems.push(`shared expense ${e.id} ("${e.label ?? "untitled"}") involves a non-demo user`);
    }
  }

  // Settlements between a demo user and anyone.
  const settlements = await db
    .select()
    .from(schema.settlements)
    .where(or(inArray(schema.settlements.fromUserId, demoIds), inArray(schema.settlements.toUserId, demoIds)));
  for (const t of settlements) {
    if (real([t.fromUserId, t.toUserId, t.createdByUserId])) problems.push(`settlement ${t.id} involves a non-demo user`);
  }

  // Groups a demo user created or belongs to (deleting one cascades to everything in it).
  const groupLinks = await db
    .select({ groupId: schema.friendGroupMembers.groupId })
    .from(schema.friendGroupMembers)
    .where(inArray(schema.friendGroupMembers.userId, demoIds));
  const created = await db
    .select({ id: schema.friendGroups.id })
    .from(schema.friendGroups)
    .where(inArray(schema.friendGroups.createdByUserId, demoIds));
  const groupIds = [...new Set([...groupLinks.map((g) => g.groupId), ...created.map((g) => g.id)])];
  if (groupIds.length) {
    const groups = await db.select().from(schema.friendGroups).where(inArray(schema.friendGroups.id, groupIds));
    const groupMembers = await db.select().from(schema.friendGroupMembers).where(inArray(schema.friendGroupMembers.groupId, groupIds));
    for (const g of groups) {
      if (real([...(g.createdByUserId ? [g.createdByUserId] : []), ...groupMembers.filter((m) => m.groupId === g.id).map((m) => m.userId)])) {
        problems.push(`group ${g.id} ("${g.name}") has non-demo members`);
      }
    }
  }
  if (problems.length) return problems;

  await db.transaction(async (tx) => {
    if (householdIds.length) {
      // Expenses and items hold members/items with `restrict`, so they go first; periods and participants cascade.
      await tx.delete(schema.expenses).where(inArray(schema.expenses.householdId, householdIds));
      await tx.delete(schema.items).where(inArray(schema.items.householdId, householdIds));
      await tx.delete(schema.members).where(inArray(schema.members.householdId, householdIds));
      await tx.delete(schema.households).where(inArray(schema.households.id, householdIds));
    }
    // Whole records only — never a share row out of someone else's expense.
    if (sharedIds.length) await tx.delete(schema.sharedExpenses).where(inArray(schema.sharedExpenses.id, sharedIds));
    if (settlements.length) await tx.delete(schema.settlements).where(inArray(schema.settlements.id, settlements.map((t) => t.id)));
    if (groupIds.length) await tx.delete(schema.friendGroups).where(inArray(schema.friendGroups.id, groupIds));
    await tx.delete(schema.personalExpenses).where(inArray(schema.personalExpenses.userId, demoIds));
    // Friendships, sessions, accounts, personal categories and profiles cascade from the user.
    await tx.delete(schema.user).where(inArray(schema.user.id, demoIds));
  });
  return [];
}

async function main() {
  const fresh = process.argv.includes("--fresh");
  // A remote database (Turso) is a real deployment however NODE_ENV is set: docs/deploy.md has you run
  // scripts against it from a laptop, where NODE_ENV is unset.
  const remote = !databaseUrl().startsWith("file:") && !databaseUrl().includes(":memory:");
  if (remote && !process.argv.includes("--force")) {
    console.error(`Refusing to seed ${databaseUrl()}: it is not a local file, and the demo accounts use a published password. Re-run with --force if you really mean it.`);
    process.exit(1);
  }
  if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
    console.error(
      "Refusing to seed with NODE_ENV=production: the demo accounts use a published password" +
        (fresh ? " and --fresh deletes data" : "") +
        ". Re-run with --force if you really mean it.",
    );
    process.exit(1);
  }
  await runMigrations();

  const existing = await db.query.user.findMany({ where: inArray(schema.user.email, [...USERS, ...FRIENDS].map((u) => u.email)) });
  if (existing.length && !fresh) {
    console.log("Demo users already exist. Re-run with --fresh to wipe and recreate.");
    process.exit(0);
  }
  if (existing.length) {
    const problems = await wipeDemo(existing.map((u) => u.id));
    if (problems.length) {
      console.error(`Not wiping: the demo accounts share records with real users.\n  - ${problems.join("\n  - ")}\nNothing was deleted.`);
      process.exit(1);
    }
    console.log("Wiped previous demo data.");
  }

  // Users through Better Auth so password hashing matches the real sign-up path.
  const userIds: string[] = [];
  for (const u of USERS) {
    const res = await auth.api.signUpEmail({ body: { name: u.name, email: u.email, password: PASSWORD } });
    userIds.push(res.user.id);
  }
  const friendIds: string[] = [];
  for (const u of FRIENDS) {
    const res = await auth.api.signUpEmail({ body: { name: u.name, email: u.email, password: PASSWORD } });
    friendIds.push(res.user.id);
  }

  const [household] = await db
    .insert(schema.households)
    .values({ name: "12B Rosewood", currency: "INR", inviteCode: generateInviteCode() })
    .returning();

  const memberRows = await db
    .insert(schema.members)
    .values(
      USERS.map((u, i) => ({
        householdId: household.id,
        userId: userIds[i],
        role: i === 0 ? ("owner" as const) : ("member" as const),
        displayName: u.name.split(" ")[0],
        color: MEMBER_COLORS[i],
      })),
    )
    .returning();

  const itemRows = await db
    .insert(schema.items)
    .values(
      PLANS.map((p) => ({
        householdId: household.id,
        name: p.name,
        category: p.category,
        emoji: p.emoji,
        purchasePriceMinor: p.purchasePrice ?? null,
        purchaseDate: p.purchaseDate ?? null,
        notes: p.notes ?? null,
      })),
    )
    .returning();

  const today = todayISO(new Date(), "Asia/Kolkata"); // the demo household's zone, not the machine's
  const months = lastNMonthKeys(12);
  const rows: (typeof schema.expenses.$inferInsert)[] = [];

  // Priya joined 4 months ago — earlier months are Alex & Sam only.
  const payerFor = (monthIdx: number) => {
    const eligible = monthIdx >= months.length - 4 ? memberRows : memberRows.slice(0, 2);
    return pick(eligible).id;
  };

  itemRows.forEach((item, idx) => {
    const plan = PLANS[idx];
    months.forEach((month, mi) => {
      const { from, to } = monthRange(month);
      const lastDay = Number(to.slice(-2));
      const dayFor = () => {
        const d = between(1, lastDay);
        const iso = `${from.slice(0, 8)}${String(d).padStart(2, "0")}`;
        return iso > today ? today : iso;
      };
      for (const [label, [[cLo, cHi], [aLo, aHi]]] of Object.entries(plan.recurring)) {
        const n = between(cLo, cHi);
        for (let k = 0; k < n; k++) {
          const date = dayFor();
          if (date > today) continue;
          rows.push({
            householdId: household.id,
            itemId: item.id,
            paidByMemberId: payerFor(mi),
            amountMinor: rupees(between(aLo, aHi)),
            date,
            label,
            createdByMemberId: memberRows[0].id,
          });
        }
      }
    });
    for (const [label, amount, monthsAgo] of plan.oneOffs ?? []) {
      const mi = months.length - 1 - monthsAgo;
      if (mi < 0) continue;
      const { from, to } = monthRange(months[mi]);
      const d = between(1, Number(to.slice(-2)));
      const date = `${from.slice(0, 8)}${String(d).padStart(2, "0")}`;
      rows.push({
        householdId: household.id,
        itemId: item.id,
        paidByMemberId: payerFor(mi),
        amountMinor: rupees(amount),
        date: date > today ? today : date,
        label,
        note: label === "Insurance" ? "Annual premium" : null,
        createdByMemberId: memberRows[0].id,
      });
    }
  });

  // Insert in chunks to keep statements small.
  for (let i = 0; i < rows.length; i += 100) await db.insert(schema.expenses).values(rows.slice(i, i + 100));

  // Personal ledgers for Alex and Sam — private, with budgets, six months deep.
  const personalPlan: Record<string, [[number, number], [number, number]]> = {
    "Food & dining": [[6, 10], [120, 650]],
    Groceries: [[1, 3], [300, 900]],
    Transport: [[6, 12], [40, 260]],
    Shopping: [[1, 3], [400, 3200]],
    Subscriptions: [[2, 3], [149, 649]],
    Entertainment: [[1, 3], [250, 900]],
    Health: [[0, 1], [300, 1500]],
  };
  const budgets: Record<string, number> = { "Food & dining": 6000, Transport: 2500, Shopping: 5000, Subscriptions: 1500, Entertainment: 2000 };
  const personalRows: (typeof schema.personalExpenses.$inferInsert)[] = [];
  for (const [ui, userId] of userIds.slice(0, 2).entries()) {
    await db.insert(schema.personalProfiles).values({ userId, currency: "INR", monthlyBudgetMinor: rupees(ui === 0 ? 25000 : 18000) });
    const cats = await db
      .insert(schema.personalCategories)
      .values(
        DEFAULT_PERSONAL_CATEGORIES.map((c, i) => ({
          userId,
          name: c.name,
          emoji: c.emoji,
          sortOrder: i,
          monthlyBudgetMinor: budgets[c.name] ? rupees(Math.round(budgets[c.name] * (ui === 0 ? 1 : 0.7))) : null,
        })),
      )
      .returning();
    const labelsFor: Record<string, string[]> = {
      "Food & dining": ["Swiggy", "Zomato", "Chai", "Lunch"],
      Groceries: ["Blinkit", "Zepto"],
      Transport: ["Metro", "Auto", "Uber", "Petrol (scooter)"],
      Shopping: ["Amazon", "Myntra", "Decathlon"],
      Subscriptions: ["Netflix", "Spotify", "Jio", "iCloud"],
      Entertainment: ["Movie", "Concert", "Board game night"],
      Health: ["Pharmacy", "Dentist"],
    };
    for (const cat of cats) {
      const plan = personalPlan[cat.name];
      if (!plan) continue;
      months.slice(-6).forEach((month) => {
        const { from, to } = monthRange(month);
        const n = between(plan[0][0], plan[0][1]);
        for (let k = 0; k < n; k++) {
          const d = between(1, Number(to.slice(-2)));
          const date = `${from.slice(0, 8)}${String(d).padStart(2, "0")}`;
          if (date > today) continue;
          personalRows.push({
            userId,
            categoryId: cat.id,
            amountMinor: rupees(between(plan[1][0], plan[1][1])),
            date,
            label: pick(labelsFor[cat.name] ?? [cat.name]),
          });
        }
      });
    }
  }
  for (let i = 0; i < personalRows.length; i += 100) await db.insert(schema.personalExpenses).values(personalRows.slice(i, i + 100));

  // --- Friends, a group, and shared expenses -------------------------------------
  const [alexId, samId] = userIds;
  const [rahulId, meeraId] = friendIds;

  // Alex is friends with both outsiders; Sam knows Rahul too.
  await db.insert(schema.friendships).values(
    [
      [alexId, rahulId, alexId],
      [alexId, meeraId, meeraId],
      [samId, rahulId, samId],
    ].map(([a, b, by]) => {
      const [userAId, userBId] = a < b ? [a, b] : [b, a];
      return { userAId, userBId, requestedByUserId: by, status: "accepted" as const, respondedAt: new Date() };
    }),
  );

  const [goa] = await db
    .insert(schema.friendGroups)
    .values({ name: "Goa trip", emoji: "🏖️", currency: "INR", createdByUserId: alexId })
    .returning();
  await db
    .insert(schema.friendGroupMembers)
    .values([alexId, samId, rahulId].map((userId) => ({ groupId: goa.id, userId })));

  /** Insert one shared expense and its shares, splitting evenly. */
  async function shared(opts: { paidBy: string; people: string[]; rupeesTotal: number; date: string; label: string; groupId?: string }) {
    const amountMinor = rupees(opts.rupeesTotal);
    const [row] = await db
      .insert(schema.sharedExpenses)
      .values({
        groupId: opts.groupId ?? null,
        paidByUserId: opts.paidBy,
        amountMinor,
        currency: "INR",
        date: opts.date,
        label: opts.label,
        splitMode: "equal" as const,
        createdByUserId: opts.paidBy,
      })
      .returning();
    // The same split the app uses, so the shares add up to the total exactly.
    const split = splitEquallyBy(amountMinor, opts.people);
    await db
      .insert(schema.sharedExpenseShares)
      .values(opts.people.map((userId) => ({ expenseId: row.id, userId, shareMinor: split[userId] })));
  }

  const day = (back: number) => {
    const d = new Date();
    d.setDate(d.getDate() - back);
    return todayISO(d);
  };

  // A dinner with just the two of them — in the same household, invisible to it.
  await shared({ paidBy: alexId, people: [alexId, samId], rupeesTotal: 2400, date: day(3), label: "Dinner at Taj" });
  await shared({ paidBy: samId, people: [alexId, samId], rupeesTotal: 900, date: day(12), label: "Movie night" });
  // Outside the household entirely.
  await shared({ paidBy: alexId, people: [alexId, rahulId, meeraId], rupeesTotal: 3600, date: day(6), label: "Cricket tickets" });
  await shared({ paidBy: meeraId, people: [alexId, meeraId], rupeesTotal: 1500, date: day(20), label: "Concert" });
  // The Goa trip.
  await shared({ paidBy: alexId, people: [alexId, samId, rahulId], rupeesTotal: 18000, date: day(40), label: "Hotel", groupId: goa.id });
  await shared({ paidBy: rahulId, people: [alexId, samId, rahulId], rupeesTotal: 7200, date: day(39), label: "Cab from airport", groupId: goa.id });
  await shared({ paidBy: samId, people: [alexId, samId, rahulId], rupeesTotal: 4500, date: day(38), label: "Seafood dinner", groupId: goa.id });

  // Rahul has paid some of the Goa balance back.
  await db.insert(schema.settlements).values({
    groupId: goa.id,
    fromUserId: rahulId,
    toUserId: alexId,
    amountMinor: rupees(3000),
    currency: "INR",
    date: day(30),
    createdByUserId: rahulId,
  });

  const priyaJoined = new Date(Date.now() - 1000 * 60 * 60 * 24 * 120);
  await db.update(schema.members).set({ joinedAt: priyaJoined }).where(eq(schema.members.id, memberRows[2].id));

  // Membership periods, as the app records them: the founders since the first
  // expense (they backfilled the year), Priya since she joined (or first paid).
  const earliest = (dates: string[]) => dates.reduce((min, d) => (d < min ? d : min), today);
  const priyaPaid = rows.filter((r) => r.paidByMemberId === memberRows[2].id).map((r) => r.date);
  const founderSince = earliest(rows.map((r) => r.date));
  await db.insert(schema.memberPeriods).values([
    { memberId: memberRows[0].id, startDate: founderSince },
    { memberId: memberRows[1].id, startDate: founderSince },
    { memberId: memberRows[2].id, startDate: earliest([todayISO(priyaJoined), ...priyaPaid]) },
  ]);

  console.log(`
✓ Seeded "${household.name}" with ${itemRows.length} items and ${rows.length} expenses, plus ${personalRows.length} personal expenses for Alex and Sam,
  and a friends ledger: 2 outside friends, a Goa trip group, 7 shared expenses.

  Sign in at http://localhost:3000/login
    ${USERS.map((u) => `${u.email.padEnd(18)} / ${PASSWORD}`).join("\n    ")}

  Invite code: ${household.inviteCode}
`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
