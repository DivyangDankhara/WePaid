/**
 * Seeds a demo household so every screen has realistic data on first run.
 *
 *   npm run db:seed            # creates the demo (refuses if it already exists)
 *   npm run db:seed -- --fresh # deletes the demo household + users first
 */
import "dotenv/config";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "../src/infrastructure/db/client";
import { runMigrations } from "../src/infrastructure/db/migrate";
import { auth } from "../src/infrastructure/auth/better-auth";
import { DEFAULT_PERSONAL_CATEGORIES, MEMBER_COLORS } from "../src/domain/constants";
import { generateInviteCode } from "../src/domain/ids";
import { lastNMonthKeys, monthRange, todayISO } from "../src/domain/dates";

const PASSWORD = "sharehold-demo";
const USERS = [
  { name: "Alex Sharma", email: "alex@demo.local" },
  { name: "Sam Sharma", email: "sam@demo.local" },
  { name: "Priya Sharma", email: "priya@demo.local" },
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

async function main() {
  const fresh = process.argv.includes("--fresh");
  await runMigrations();

  const existing = await db.query.user.findMany({ where: inArray(schema.user.email, USERS.map((u) => u.email)) });
  if (existing.length && !fresh) {
    console.log("Demo users already exist. Re-run with --fresh to wipe and recreate.");
    process.exit(0);
  }
  if (existing.length) {
    const memberships = await db.query.members.findMany({ where: inArray(schema.members.userId, existing.map((u) => u.id)) });
    const householdIds = [...new Set(memberships.map((m) => m.householdId))];
    if (householdIds.length) {
      // Expenses/items/members cascade from households; delete them first to satisfy the restrict FKs.
      await db.delete(schema.expenses).where(inArray(schema.expenses.householdId, householdIds));
      await db.delete(schema.items).where(inArray(schema.items.householdId, householdIds));
      await db.delete(schema.members).where(inArray(schema.members.householdId, householdIds));
      await db.delete(schema.households).where(inArray(schema.households.id, householdIds));
    }
    await db.delete(schema.personalExpenses).where(inArray(schema.personalExpenses.userId, existing.map((u) => u.id)));
    await db.delete(schema.user).where(inArray(schema.user.id, existing.map((u) => u.id)));
    console.log("Wiped previous demo data.");
  }

  // Users through Better Auth so password hashing matches the real sign-up path.
  const userIds: string[] = [];
  for (const u of USERS) {
    const res = await auth.api.signUpEmail({ body: { name: u.name, email: u.email, password: PASSWORD } });
    userIds.push(res.user.id);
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

  const today = todayISO();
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

  await db.update(schema.members).set({ joinedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 120) }).where(eq(schema.members.id, memberRows[2].id));

  console.log(`
✓ Seeded "${household.name}" with ${itemRows.length} items and ${rows.length} expenses, plus ${personalRows.length} personal expenses for Alex and Sam.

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
