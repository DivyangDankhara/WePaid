/**
 * Household expenses with a participant subset — the "three of us went for
 * panipuri, dad and bro didn't" case. It is still household spend and still
 * shows in the household ledger; only the fair share narrows.
 */
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});
vi.mock("server-only", () => ({}));

import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import { createUseCases } from "@wepaid/core/application/use-cases";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { drizzleRepositories } from "@/infrastructure/repositories";

const app = createUseCases(drizzleRepositories);

const userOf = (id: string, name: string): UserContext => ({ userId: id, user: { id, name, email: `${id}@demo.local` } });
const me = userOf("u-me", "Me");
const wife = userOf("u-wife", "Wife");
const mum = userOf("u-mum", "Mum");
const dad = userOf("u-dad", "Dad");

let ctx: MemberContext;
let itemId: string;
let ids: Record<string, string>;

beforeAll(async () => {
  await runMigrations();
});

beforeEach(async () => {
  for (const t of [
    schema.expenseParticipants,
    schema.expenses,
    schema.items,
    schema.members,
    schema.households,
    schema.personalProfiles,
    schema.user,
    schema.rateLimit,
  ]) {
    await db.delete(t);
  }
  for (const u of [me, wife, mum, dad]) {
    await db.insert(schema.user).values({ id: u.userId, name: u.user.name, email: u.user.email }).onConflictDoNothing();
  }

  const { household } = await app.household.create(me, { name: "Home", currency: "INR" });
  for (const u of [wife, mum, dad]) await app.household.join(u, { code: household.inviteCode });

  ctx = (await app.household.membershipOf(me))!;
  const members = await app.household.listMembers(ctx);
  ids = Object.fromEntries(members.map((m) => [m.userId, m.id]));
  itemId = (await app.items.create(ctx, { name: "Kitchen", category: "space", emoji: "🍳" })).id;
});

const panipuri = (participantMemberIds?: string[]) => ({
  itemId,
  paidByMemberId: ids["u-me"],
  amount: "300",
  date: "2026-09-20",
  label: "Panipuri",
  ...(participantMemberIds ? { participantMemberIds } : {}),
});

describe("participants", () => {
  it("defaults to the whole household when none are given", async () => {
    await app.expenses.create(ctx, panipuri());
    const [row] = await app.expenses.list(ctx);
    expect(row.participants).toEqual([]); // stored as "everyone", not a snapshot

    const people = await app.summaries.people(ctx, "all");
    expect(people.members.every((m) => m.fairShare === 7500)).toBe(true);
  });

  it("charges only the people who were there", async () => {
    await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"], ids["u-mum"]]));

    const people = await app.summaries.people(ctx, "all");
    const share = (userId: string) => people.members.find((m) => m.memberId === ids[userId])!;
    expect(share("u-me").fairShare).toBe(10000);
    expect(share("u-wife").fairShare).toBe(10000);
    expect(share("u-mum").fairShare).toBe(10000);
    expect(share("u-dad").fairShare).toBe(0);

    // Me paid ₹300 and owed ₹100, so I am ₹200 ahead; the deltas still net to zero.
    expect(share("u-me").delta).toBe(20000);
    expect(people.members.reduce((t, m) => t + m.delta, 0)).toBe(0);
  });

  it("still counts as household spend", async () => {
    await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"]]));
    expect(await app.expenses.aggregate(ctx, {})).toEqual({ total: 30000, count: 1 });
    const dash = await app.summaries.dashboard(ctx, "2026-09");
    expect(dash.monthTotal).toBe(30000);
  });

  it("collapses 'everyone selected' back to no restriction", async () => {
    await app.expenses.create(ctx, panipuri(Object.values(ids)));
    const [row] = await app.expenses.list(ctx);
    expect(row.participants).toEqual([]);
  });

  it("lists who was on it", async () => {
    await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"]]));
    const [row] = await app.expenses.list(ctx);
    expect(row.participants.map((p) => p.displayName).sort()).toEqual(["Me", "Wife"]);
  });

  it("rejects an empty participant list", async () => {
    await expect(app.expenses.create(ctx, panipuri([]))).rejects.toMatchObject({ status: 400 });
  });

  it("rejects someone outside the household", async () => {
    await expect(app.expenses.create(ctx, panipuri([ids["u-me"], "someone-else"]))).rejects.toMatchObject({ status: 400 });
  });

  it("can be narrowed and widened by editing", async () => {
    const created = await app.expenses.create(ctx, panipuri());
    await app.expenses.update(ctx, created.id, panipuri([ids["u-me"], ids["u-wife"]]));
    let [row] = await app.expenses.list(ctx);
    expect(row.participants).toHaveLength(2);

    // Widening back means naming everyone; leaving the list out keeps it (see below).
    await app.expenses.update(ctx, created.id, panipuri(Object.values(ids)));
    [row] = await app.expenses.list(ctx);
    expect(row.participants).toEqual([]);
  });

  it("keeps a departed member on an expense they were really on", async () => {
    const created = await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"], ids["u-dad"]]));
    await app.household.removeMember(ctx, ids["u-dad"]);

    // Editing the amount must not fail just because one participant has left.
    await app.expenses.update(ctx, created.id, {
      ...panipuri([ids["u-me"], ids["u-wife"], ids["u-dad"]]),
      amount: "600",
    });
    const [row] = await app.expenses.list(ctx);
    expect(row.amountMinor).toBe(60000);
    expect(row.participants).toHaveLength(3);

    // Their ₹200 share is not redistributed onto the people who remain.
    const people = await app.summaries.people(ctx, "all");
    expect(people.members.find((m) => m.memberId === ids["u-me"])!.fairShare).toBe(20000);
  });
});

describe("participants on edit", () => {
  const participantIds = async () => (await app.expenses.list(ctx))[0].participants.map((p) => p.memberId).sort();

  it("keeps the list when an edit leaves it out", async () => {
    const created = await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"]]));
    await app.expenses.update(ctx, created.id, { ...panipuri(), amount: "450" });
    expect(await participantIds()).toEqual([ids["u-me"], ids["u-wife"]].sort());
    expect((await app.expenses.get(ctx, created.id)).amountMinor).toBe(45000);
  });

  it("keeps 'everyone' when an edit leaves it out", async () => {
    const created = await app.expenses.create(ctx, panipuri());
    await app.expenses.update(ctx, created.id, { ...panipuri(), amount: "450" });
    expect(await participantIds()).toEqual([]);
  });

  it("replaces the list with an explicit one, and collapses every active member to 'everyone'", async () => {
    const created = await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"]]));
    await app.expenses.update(ctx, created.id, panipuri([ids["u-mum"]]));
    expect(await participantIds()).toEqual([ids["u-mum"]]);
    await app.expenses.update(ctx, created.id, panipuri(Object.values(ids)));
    expect(await participantIds()).toEqual([]);
  });

  it("does not let someone who has left be newly added", async () => {
    await app.household.removeMember(ctx, ids["u-dad"]);
    await expect(app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-dad"]]))).rejects.toMatchObject({
      status: 400,
      fieldErrors: { participantMemberIds: [expect.stringContaining("has left")] },
    });
    const created = await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"]]));
    await expect(app.expenses.update(ctx, created.id, panipuri([ids["u-me"], ids["u-dad"]]))).rejects.toMatchObject({ status: 400 });
    expect(await participantIds()).toEqual([ids["u-me"], ids["u-wife"]].sort());
  });

  it("keeps a list that is every active member plus someone who has left explicit", async () => {
    const created = await app.expenses.create(ctx, panipuri(Object.values(ids)));
    await app.expenses.update(ctx, created.id, panipuri([ids["u-me"], ids["u-wife"], ids["u-dad"]]));
    await app.household.removeMember(ctx, ids["u-dad"]);

    // Me, Wife, Mum are the active household now; Dad was really there.
    await app.expenses.update(ctx, created.id, panipuri([ids["u-me"], ids["u-wife"], ids["u-mum"], ids["u-dad"]]));
    expect(await participantIds()).toEqual(Object.values(ids).sort());
  });
});

describe("atomic writes", () => {
  // A participant row that can't be written (unknown member → foreign key) must
  // take the expense row down with it, and an edit must not half-apply.
  const row = () => ({
    householdId: ctx.householdId,
    itemId,
    paidByMemberId: ids["u-me"],
    amountMinor: 30000,
    date: "2026-09-20",
    label: null,
    note: null,
    createdByMemberId: ids["u-me"],
  });

  it("creates the expense and its participants together or not at all", async () => {
    await expect(drizzleRepositories.expenses.create(row(), [ids["u-me"], "no-such-member"])).rejects.toThrow();
    expect(await app.expenses.aggregate(ctx, {})).toEqual({ total: 0, count: 0 });
  });

  it("updates the expense and its participants together or not at all", async () => {
    const created = await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"]]));
    await expect(drizzleRepositories.expenses.update(created.id, { amountMinor: 90000 }, [ids["u-me"], "no-such-member"])).rejects.toThrow();
    const [after] = await app.expenses.list(ctx);
    expect(after.amountMinor).toBe(30000);
    expect(after.participants.map((p) => p.memberId).sort()).toEqual([ids["u-me"], ids["u-wife"]].sort());
  });

  it("serialises concurrent edits: amount and participants always come from the same request", async () => {
    const created = await app.expenses.create(ctx, panipuri([ids["u-me"], ids["u-wife"]]));
    await Promise.all([
      app.expenses.update(ctx, created.id, { ...panipuri([ids["u-me"]]), amount: "100" }),
      app.expenses.update(ctx, created.id, { ...panipuri([ids["u-mum"], ids["u-dad"]]), amount: "900" }),
    ]);
    const [after] = await app.expenses.list(ctx);
    const people = after.participants.map((p) => p.memberId).sort();
    if (after.amountMinor === 10000) expect(people).toEqual([ids["u-me"]]);
    else expect(people).toEqual([ids["u-mum"], ids["u-dad"]].sort());
  });
});

describe("amounts", () => {
  it("parses strictly in the household's currency", async () => {
    await expect(app.expenses.create(ctx, { ...panipuri(), amount: "1e3" })).rejects.toMatchObject({ status: 400 });
    await expect(app.expenses.create(ctx, { ...panipuri(), amount: "0" })).rejects.toMatchObject({ status: 400 });
    await expect(app.expenses.create(ctx, { ...panipuri(), amount: "4111111111111111" })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { amount: [expect.stringMatching(/too large|most you can enter/)] },
    });
    expect(await app.expenses.list(ctx)).toHaveLength(0);
  });

  it("gives a field error for decimals in a zero-decimal currency", async () => {
    await db.insert(schema.user).values({ id: "u-jp", name: "Kenji", email: "u-jp@demo.local" });
    const jp: UserContext = userOf("u-jp", "Kenji");
    await app.household.create(jp, { name: "Tokyo", currency: "JPY" });
    const jpCtx = (await app.household.membershipOf(jp))!;
    const jpItem = await app.items.create(jpCtx, { name: "Rice cooker", category: "appliance", emoji: "🍚" });
    const input = { itemId: jpItem.id, paidByMemberId: jpCtx.member.id, amount: "1500.50", date: "2026-09-20" };

    await expect(app.expenses.create(jpCtx, input)).rejects.toMatchObject({
      status: 400,
      fieldErrors: { amount: ["JPY amounts have no decimals"] },
    });
    const created = await app.expenses.create(jpCtx, { ...input, amount: "1500" });
    expect(created.amountMinor).toBe(1500);
    await expect(app.expenses.update(jpCtx, created.id, input)).rejects.toMatchObject({ status: 400 });
    expect((await app.expenses.get(jpCtx, created.id)).amountMinor).toBe(1500);
  });
});

describe("labels", () => {
  const add = (label: string, note?: string) => app.expenses.create(ctx, { ...panipuri(), label, ...(note ? { note } : {}) });

  it("adopts the household's existing casing on save", async () => {
    await add("Groceries");
    await add("Groceries");
    await add("groceries");
    await add("GROCERIES");
    expect((await app.expenses.list(ctx)).map((e) => e.label)).toEqual(["Groceries", "Groceries", "Groceries", "Groceries"]);
  });

  it("lets an edit fix the casing of a label only that expense uses", async () => {
    const typo = await add("fuel");
    await app.expenses.update(ctx, typo.id, { ...panipuri(), label: "Fuel" });
    expect((await app.expenses.get(ctx, typo.id)).label).toBe("Fuel");
  });

  it("filters by label case-insensitively and folds existing variants in suggestions", async () => {
    // Variants recorded before canonicalisation existed.
    for (const label of ["Fuel", "Fuel", "fuel", "FUEL", "Service"]) {
      await db.insert(schema.expenses).values({
        householdId: ctx.householdId,
        itemId,
        paidByMemberId: ids["u-me"],
        amountMinor: 100,
        date: "2026-09-20",
        label,
        createdByMemberId: ids["u-me"],
      });
    }
    expect(await app.expenses.aggregate(ctx, { label: "fuel" })).toEqual({ total: 400, count: 4 });

    const { byItem, all } = await app.expenses.labels(ctx);
    expect(all).toEqual(["Fuel", "Service"]);
    // "Fuel" (4 uses) is suggested; "Service" was used once, so it only appears if it is a category starter.
    expect(byItem[itemId][0]).toBe("Fuel");
    expect(byItem[itemId].filter((l) => l.toLowerCase() === "fuel")).toEqual(["Fuel"]);
  });

  it("does not suggest a label used only once", async () => {
    await add("Grocceries");
    const { byItem } = await app.expenses.labels(ctx);
    expect(byItem[itemId]).not.toContain("Grocceries");
    await add("Grocceries");
    expect((await app.expenses.labels(ctx)).byItem[itemId]).toContain("Grocceries");
  });

  it("searches for % and _ literally", async () => {
    await add("50% off");
    await add("Rent", "flat_2");
    await add("Water");
    expect((await app.expenses.list(ctx, { q: "%" })).map((e) => e.label)).toEqual(["50% off"]);
    expect((await app.expenses.list(ctx, { q: "_" })).map((e) => e.label)).toEqual(["Rent"]);
    expect(await app.expenses.aggregate(ctx, { q: "wat" })).toMatchObject({ count: 1 });
  });

  it("rejects an impossible month filter", async () => {
    for (const month of ["2026-13", "2026-00", "9999-99", "garbage"]) {
      await expect(app.expenses.list(ctx, { month })).rejects.toMatchObject({ status: 400 });
      await expect(app.expenses.aggregate(ctx, { month })).rejects.toMatchObject({ status: 400 });
    }
    expect(await app.expenses.list(ctx, { month: "2026-09" })).toEqual([]);
  });
});

describe("argument types", () => {
  it("refuses ids that aren't strings", async () => {
    await app.expenses.create(ctx, panipuri());
    for (const id of [{}, ["x"], 1, ""]) {
      await expect(app.expenses.get(ctx, id as never)).rejects.toMatchObject({ status: 400 });
      await expect(app.expenses.update(ctx, id as never, panipuri())).rejects.toMatchObject({ status: 400 });
      await expect(app.expenses.delete(ctx, id as never)).rejects.toMatchObject({ status: 400 });
    }
    expect(await app.expenses.aggregate(ctx, {})).toMatchObject({ count: 1 });
  });
});

describe("'everyone' means the people there on the expense's date", () => {
  it("stores today's whole household by name on an expense dated before someone joined", async () => {
    // Everyone in the household before Kid joins; the expense is dated before that.
    await db.insert(schema.user).values({ id: "u-kid", name: "Kid", email: "kid@demo.local" }).onConflictDoNothing();
    // Kid joins a month after the household started (a same-day joiner would count as a founder).
    vi.setSystemTime(new Date(Date.now() + 30 * 86_400_000));
    await app.household.join(userOf("u-kid", "Kid"), { code: ctx.household.inviteCode });
    const kid = (await app.household.listMembers(ctx)).find((m) => m.userId === "u-kid")!;
    const everyoneToday = (await app.household.listMembers(ctx)).map((m) => m.id);
    const created = await app.expenses.create(ctx, { ...panipuri(everyoneToday), date: "2026-01-05" });
    const stored = await db.select().from(schema.expenseParticipants).where(eq(schema.expenseParticipants.expenseId, created.id));
    // Kid was not in the household on 5 Jan, so "no rows" (whoever was there then) would leave Kid out.
    expect(stored.map((r) => r.memberId)).toContain(kid.id);
  });
});

describe("list filters and day totals", () => {
  const add = (amount: string, date: string) => app.expenses.create(ctx, { itemId, paidByMemberId: ids["u-me"], amount, date });

  it("filters by calendar year, and refuses a malformed one", async () => {
    await add("100", "2025-12-31");
    await add("200", "2026-01-01");
    await add("400", "2026-09-20");
    expect(await app.expenses.aggregate(ctx, { year: "2026" })).toEqual({ total: 60000, count: 2 });
    await expect(app.expenses.list(ctx, { year: "26" })).rejects.toMatchObject({ status: 400 });
  });

  it("gives a day's whole total even when only part of the day is on the page", async () => {
    await add("100", "2026-09-20");
    await add("200", "2026-09-20");
    await add("400", "2026-09-19");
    const page = await app.expenses.list(ctx, { limit: 1 });
    const totals = await app.expenses.dayTotals(ctx, { limit: 1 }, page.map((e) => e.date));
    expect(totals).toEqual({ "2026-09-20": { total: 30000, count: 2 } });
  });
});

describe("low-severity rules (Dec 2026 review)", () => {
  const add = (amount: string, extra: Record<string, unknown> = {}) =>
    app.expenses.create(ctx, { itemId, paidByMemberId: ids["u-me"], amount, date: "2026-09-01", ...extra });

  it("a ¥100bn expense is allowed in a JPY household (the cap is the currency's, not the rupee's)", async () => {
    await db.update(schema.households).set({ currency: "JPY" }).where(eq(schema.households.id, ctx.householdId));
    const jpy = (await app.household.membershipOf(me))!;
    const created = await app.expenses.create(jpy, { itemId, paidByMemberId: ids["u-me"], amount: "100,000,000,000", date: "2026-09-01" });
    expect(created.amountMinor).toBe(100_000_000_000);
    await expect(app.expenses.create(jpy, { itemId, paidByMemberId: ids["u-me"], amount: "100,000,000,001", date: "2026-09-01" })).rejects.toMatchObject({ status: 400 });
  });

  it("refuses a date after the household's tomorrow", async () => {
    const far = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    await expect(add("10", { date: far })).rejects.toMatchObject({ status: 400 });
  });

  it("matches labels across case in every script, keeping the household's spelling", async () => {
    await add("10", { label: "Épicerie" });
    await add("10", { label: "Épicerie" });
    const third = await add("10", { label: "ÉPICERIE" });
    expect(third.label).toBe("Épicerie");
    expect(await app.expenses.aggregate(ctx, { label: "épicerie" })).toMatchObject({ count: 3 });
  });

  it("cleans invisible characters out of labels and notes", async () => {
    const e = await add("10", { label: "Fuel​", note: "line one\r\nline two‮" });
    expect(e.label).toBe("Fuel");
    expect(e.note).toBe("line one\nline two");
  });

  it("refuses a second item whose name differs only in case", async () => {
    await expect(app.items.create(ctx, { name: "KITCHEN", category: "space", emoji: "🍳" })).rejects.toMatchObject({ status: 400 });
    await expect(app.items.create(ctx, { name: "Garden", category: "space", emoji: "G" })).rejects.toMatchObject({ status: 400 });
  });
});

describe("search", () => {
  it("finds expenses by item name and by payer name, not only label and note", async () => {
    await app.expenses.create(ctx, { itemId, paidByMemberId: ids["u-wife"], amount: "10", date: "2026-09-01", label: "Gas" });
    expect((await app.expenses.list(ctx, { q: "kitch" })).length).toBe(1);
    expect((await app.expenses.list(ctx, { q: "Wife" })).length).toBe(1);
    expect((await app.expenses.list(ctx, { q: "nothing-like-this" })).length).toBe(0);
  });
});
