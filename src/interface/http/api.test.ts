/**
 * The mobile path, end to end: sign in through Better Auth, get a bearer token,
 * call the /api/v1 route handlers with `Authorization: Bearer …` against a real
 * in-memory SQLite with the real migrations. No Next.js server needed — route
 * handlers are plain (Request) => Response functions.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
  process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";
  process.env.BETTER_AUTH_URL = "http://test.local";
  process.env.TRUSTED_ORIGINS = "capacitor://localhost";
});
vi.mock("server-only", () => ({}));

import { runMigrations } from "@/infrastructure/db/migrate";
import { auth } from "@/infrastructure/auth/better-auth";
import * as me from "@/app/api/v1/me/route";
import * as summary from "@/app/api/v1/summary/route";
import * as household from "@/app/api/v1/household/route";
import * as join from "@/app/api/v1/household/join/route";
import * as items from "@/app/api/v1/items/route";
import * as itemSummary from "@/app/api/v1/items/[id]/summary/route";
import * as expenses from "@/app/api/v1/expenses/route";
import * as expense from "@/app/api/v1/expenses/[id]/route";
import * as people from "@/app/api/v1/people/route";
import * as meCategories from "@/app/api/v1/me/categories/route";
import * as meExpenses from "@/app/api/v1/me/expenses/route";
import * as meSummary from "@/app/api/v1/me/summary/route";
import * as meta from "@/app/api/v1/meta/route";
import * as friends from "@/app/api/v1/friends/route";
import * as friendRequest from "@/app/api/v1/friends/requests/[id]/route";
import * as friendLedger from "@/app/api/v1/friends/[id]/route";
import * as participants from "@/app/api/v1/friends/participants/route";
import * as shared from "@/app/api/v1/shared/route";
import * as sharedOne from "@/app/api/v1/shared/[id]/route";
import * as groups from "@/app/api/v1/groups/route";
import * as settlements from "@/app/api/v1/settlements/route";

type Handler = (req: Request, args?: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;

async function call(
  handler: Handler,
  method: string,
  path: string,
  opts: { token?: string; body?: unknown; params?: Record<string, string>; headers?: Record<string, string> } = {},
) {
  const req = new Request(`http://test.local${path}`, {
    method,
    headers: {
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.headers ?? {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

async function signIn(email: string, password: string) {
  const res = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const token = res.headers.get("set-auth-token");
  if (!token) throw new Error("no bearer token on sign-in response");
  return token;
}

let alex: string;
let sam: string;
let inviteCode: string;
let carId: string;
let expenseId: string;

beforeAll(async () => {
  await runMigrations();
  await auth.api.signUpEmail({ body: { name: "Alex", email: "alex@api.test", password: "password-123" } });
  await auth.api.signUpEmail({ body: { name: "Sam", email: "sam@api.test", password: "password-123" } });
  alex = await signIn("alex@api.test", "password-123");
  sam = await signIn("sam@api.test", "password-123");
});

describe("auth & access", () => {
  it("rejects missing and bogus bearer tokens with 401", async () => {
    expect((await call(me.GET, "GET", "/api/v1/me")).status).toBe(401);
    const r = await call(me.GET, "GET", "/api/v1/me", { token: "nope" });
    expect(r.status).toBe(401);
    expect(r.body).toMatchObject({ error: { code: "unauthenticated" } });
  });
  it("/me works before joining a household; household endpoints return 403 no_household", async () => {
    const r = await call(me.GET, "GET", "/api/v1/me", { token: alex });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ user: { email: "alex@api.test" }, membership: null, personal: { currency: "INR" } });
    const s = await call(summary.GET, "GET", "/api/v1/summary", { token: alex });
    expect(s.status).toBe(403);
    expect(s.body.error.code).toBe("no_household");
  });
  it("serves reference data without auth", async () => {
    const r = await call(meta.GET, "GET", "/api/v1/meta");
    expect(r.status).toBe(200);
    expect(r.body.data.currencies.some((c: { code: string }) => c.code === "INR")).toBe(true);
  });
});

describe("household lifecycle", () => {
  it("create → invite → join; roles enforced", async () => {
    const created = await call(household.POST, "POST", "/api/v1/household", { token: alex, body: { name: "API House", currency: "INR" } });
    expect(created.status).toBe(201);
    inviteCode = created.body.data.household.inviteCode;
    expect(inviteCode).toMatch(/^[A-Z2-9]{8}$/);

    const again = await call(household.POST, "POST", "/api/v1/household", { token: alex, body: { name: "Another", currency: "INR" } });
    expect(again.status).toBe(409);

    const bad = await call(join.POST, "POST", "/api/v1/household/join", { token: sam, body: { code: "ZZZZ2222" } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fieldErrors.code).toBeDefined();

    const joined = await call(join.POST, "POST", "/api/v1/household/join", { token: sam, body: { code: inviteCode } });
    expect(joined.status).toBe(201);
    expect(joined.body.data.member.role).toBe("member");

    const rename = await call(household.PATCH, "PATCH", "/api/v1/household", { token: sam, body: { name: "Hijack", currency: "INR" } });
    expect(rename.status).toBe(403);
    const ok = await call(household.PATCH, "PATCH", "/api/v1/household", { token: alex, body: { name: "API Home", currency: "INR" } });
    expect(ok.status).toBe(200);
    expect(ok.body.data.name).toBe("API Home");
  });
});

describe("items & expenses", () => {
  it("creates an item and an expense, validates input, and reports it in the summaries", async () => {
    const item = await call(items.POST, "POST", "/api/v1/items", { token: alex, body: { name: "Car", category: "vehicle", emoji: "🚗" } });
    expect(item.status).toBe(201);
    carId = item.body.data.id;

    const meRes = await call(me.GET, "GET", "/api/v1/me", { token: alex });
    const alexMemberId = meRes.body.data.membership.member.id;

    const bad = await call(expenses.POST, "POST", "/api/v1/expenses", {
      token: alex,
      body: { itemId: carId, paidByMemberId: alexMemberId, amount: "-5", date: "2026-09-21" },
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fieldErrors.amount).toBeDefined();

    const created = await call(expenses.POST, "POST", "/api/v1/expenses", {
      token: alex,
      body: { itemId: carId, paidByMemberId: alexMemberId, amount: "1,500.50", date: "2026-09-21", label: "Fuel" },
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ amountMinor: 150050, label: "Fuel" });
    expenseId = created.body.data.id;

    const list = await call(expenses.GET, "GET", "/api/v1/expenses?month=2026-09", { token: alex });
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].item.name).toBe("Car");
    expect(list.headers.get("X-Has-More")).toBe("0");

    const dash = await call(summary.GET, "GET", "/api/v1/summary?month=2026-09", { token: alex });
    expect(dash.body.data.monthTotal).toBe(150050);
    expect(dash.body.data.topItems[0]).toMatchObject({ name: "Car", total: 150050 });

    const is = await call(itemSummary.GET, "GET", `/api/v1/items/${carId}/summary?month=2026-09`, { token: alex, params: { id: carId } });
    expect(is.body.data).toMatchObject({ monthTotal: 150050, allTimeTotal: 150050 });
    expect(is.body.data.labels[0]).toMatchObject({ label: "Fuel", total: 150050 });

    // range=all, not month: the expense is dated 2026-09-21, and "this month" moves with the clock.
    const ppl = await call(people.GET, "GET", "/api/v1/people?range=all", { token: sam });
    expect(ppl.status).toBe(200);
    expect(ppl.body.data.members).toHaveLength(2);
    expect(ppl.body.data.matrix.cells[carId][alexMemberId]).toBe(150050);
  });

  it("edits and deletes; a member of another household cannot see it", async () => {
    const outsider = await (async () => {
      await auth.api.signUpEmail({ body: { name: "Zed", email: "zed@api.test", password: "password-123" } });
      const t = await signIn("zed@api.test", "password-123");
      await call(household.POST, "POST", "/api/v1/household", { token: t, body: { name: "Elsewhere", currency: "INR" } });
      return t;
    })();
    const foreign = await call(expense.GET, "GET", `/api/v1/expenses/${expenseId}`, { token: outsider, params: { id: expenseId } });
    expect(foreign.status).toBe(404);

    const meRes = await call(me.GET, "GET", "/api/v1/me", { token: sam });
    const samMemberId = meRes.body.data.membership.member.id;
    const edited = await call(expense.PATCH, "PATCH", `/api/v1/expenses/${expenseId}`, {
      token: sam,
      params: { id: expenseId },
      body: { itemId: carId, paidByMemberId: samMemberId, amount: "1000", date: "2026-09-20", label: "Service" },
    });
    expect(edited.status).toBe(200);
    expect(edited.body.data).toMatchObject({ amountMinor: 100000, paidByMemberId: samMemberId });

    expect((await call(expense.DELETE, "DELETE", `/api/v1/expenses/${expenseId}`, { token: alex, params: { id: expenseId } })).status).toBe(204);
    expect((await call(expense.DELETE, "DELETE", `/api/v1/expenses/${expenseId}`, { token: alex, params: { id: expenseId } })).status).toBe(404);
  });
});

describe("personal ledger", () => {
  it("is private per user and needs no household", async () => {
    const cat = await call(meCategories.POST, "POST", "/api/v1/me/categories", { token: alex, body: { name: "Coffee", emoji: "☕", monthlyBudget: "1500" } });
    expect(cat.status).toBe(201);
    expect(cat.body.data.monthlyBudgetMinor).toBe(150000);

    const exp = await call(meExpenses.POST, "POST", "/api/v1/me/expenses", {
      token: alex,
      body: { categoryId: cat.body.data.id, amount: "120", date: "2026-09-21", label: "Flat white" },
    });
    expect(exp.status).toBe(201);

    const mine = await call(meExpenses.GET, "GET", "/api/v1/me/expenses", { token: alex });
    expect(mine.body.data).toHaveLength(1);
    const theirs = await call(meExpenses.GET, "GET", "/api/v1/me/expenses", { token: sam });
    expect(theirs.body.data).toHaveLength(0);

    const s = await call(meSummary.GET, "GET", "/api/v1/me/summary?month=2026-09", { token: alex });
    expect(s.status).toBe(200);
    expect(s.body.data.monthTotal).toBe(12000);
    const coffee = s.body.data.categories.find((c: { name: string }) => c.name === "Coffee");
    expect(coffee.status.pace).toBe("under");
  });
});

describe("friends & shared expenses", () => {
  it("sends a request that only the recipient can accept", async () => {
    const sent = await call(friends.POST, "POST", "/api/v1/friends", { token: alex, body: { email: "sam@api.test" } });
    expect(sent.status).toBe(201);
    expect(sent.body.data).toEqual({ status: "sent" });

    const alexView = await call(friends.GET, "GET", "/api/v1/friends", { token: alex });
    const pendingId = alexView.body.data.outgoing[0].friendshipId;
    // The sender cannot accept their own request.
    const selfAccept = await call(friendRequest.POST, "POST", `/api/v1/friends/requests/${pendingId}`, {
      token: alex,
      body: { accept: true },
      params: { id: pendingId },
    });
    expect(selfAccept.status).toBe(403);

    const accepted = await call(friendRequest.POST, "POST", `/api/v1/friends/requests/${pendingId}`, {
      token: sam,
      body: { accept: true },
      params: { id: pendingId },
    });
    expect(accepted.status).toBe(204);

    const after = await call(friends.GET, "GET", "/api/v1/friends", { token: alex });
    expect(after.body.data.friends.map((f: { name: string }) => f.name)).toContain("Sam");
  });

  it("offers friends and household members as participants", async () => {
    const r = await call(participants.GET, "GET", "/api/v1/friends/participants", { token: alex });
    expect(r.status).toBe(200);
    expect(r.body.data.some((p: { name: string }) => p.name === "Sam")).toBe(true);
  });

  let sharedId: string;

  it("splits an expense and records the balance both ways", async () => {
    const meRes = await call(me.GET, "GET", "/api/v1/me", { token: alex });
    const alexId = meRes.body.data.user.id;
    const samRes = await call(me.GET, "GET", "/api/v1/me", { token: sam });
    const samId = samRes.body.data.user.id;

    const created = await call(shared.POST, "POST", "/api/v1/shared", {
      token: alex,
      body: {
        paidByUserId: alexId,
        amount: "1000",
        currency: "INR",
        date: "2026-09-20",
        label: "Dinner",
        splitMode: "equal",
        participants: [{ userId: alexId }, { userId: samId }],
      },
    });
    expect(created.status).toBe(201);
    sharedId = created.body.data.id;

    const alexBalance = await call(friends.GET, "GET", "/api/v1/friends", { token: alex });
    expect(alexBalance.body.data.totals).toEqual([{ currency: "INR", owed: 50000, owe: 0, net: 50000 }]);
    const samBalance = await call(friends.GET, "GET", "/api/v1/friends", { token: sam });
    expect(samBalance.body.data.totals).toEqual([{ currency: "INR", owed: 0, owe: 50000, net: -50000 }]);

    const ledger = await call(friendLedger.GET, "GET", `/api/v1/friends/${samId}`, { token: alex, params: { id: samId } });
    expect(ledger.body.data.balances).toEqual([{ currency: "INR", amountMinor: 50000 }]);
    expect(ledger.body.data.expenses).toHaveLength(1);
  });

  it("hides a shared expense from someone who is not on it", async () => {
    await auth.api.signUpEmail({ body: { name: "Mallory", email: "mallory@api.test", password: "password-123" } });
    const mallory = await signIn("mallory@api.test", "password-123");
    const r = await call(sharedOne.GET, "GET", `/api/v1/shared/${sharedId}`, { token: mallory, params: { id: sharedId } });
    expect(r.status).toBe(404);
    const list = await call(shared.GET, "GET", "/api/v1/shared", { token: mallory });
    expect(list.body.data).toHaveLength(0);
  });

  it("rejects exact shares that do not add up", async () => {
    const meRes = await call(me.GET, "GET", "/api/v1/me", { token: alex });
    const alexId = meRes.body.data.user.id;
    const samRes = await call(me.GET, "GET", "/api/v1/me", { token: sam });
    const samId = samRes.body.data.user.id;
    const r = await call(shared.POST, "POST", "/api/v1/shared", {
      token: alex,
      body: {
        paidByUserId: alexId,
        amount: "1000",
        currency: "INR",
        date: "2026-09-20",
        splitMode: "exact",
        participants: [
          { userId: alexId, amount: "400" },
          { userId: samId, amount: "400" },
        ],
      },
    });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe("validation_error");
  });

  it("settles a balance to zero", async () => {
    const samRes = await call(me.GET, "GET", "/api/v1/me", { token: sam });
    const samId = samRes.body.data.user.id;
    const r = await call(settlements.POST, "POST", "/api/v1/settlements", {
      token: alex,
      body: { otherUserId: samId, direction: "theyPaidMe", amount: "500", currency: "INR", date: "2026-09-21" },
    });
    expect(r.status).toBe(201);
    const after = await call(friends.GET, "GET", "/api/v1/friends", { token: alex });
    expect(after.body.data.totals).toEqual([]);
  });

  it("creates a group and keeps outsiders out of it", async () => {
    const samRes = await call(me.GET, "GET", "/api/v1/me", { token: sam });
    const samId = samRes.body.data.user.id;
    const created = await call(groups.POST, "POST", "/api/v1/groups", {
      token: alex,
      body: { name: "Goa", emoji: "🏖️", currency: "INR", memberIds: [samId] },
    });
    expect(created.status).toBe(201);

    const mallory = await signIn("mallory@api.test", "password-123");
    const theirs = await call(groups.GET, "GET", "/api/v1/groups", { token: mallory });
    expect(theirs.body.data).toHaveLength(0);
  });
});

describe("CORS", () => {
  it("answers preflight for trusted origins only", async () => {
    const ok = await call(me.OPTIONS, "OPTIONS", "/api/v1/me", { headers: { origin: "capacitor://localhost" } });
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe("capacitor://localhost");
    expect(ok.headers.get("access-control-expose-headers")).toContain("set-auth-token");
    const nope = await call(me.OPTIONS, "OPTIONS", "/api/v1/me", { headers: { origin: "https://evil.example" } });
    expect(nope.headers.get("access-control-allow-origin")).toBeNull();
  });
});
