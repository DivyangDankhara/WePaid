/// <reference types="vite/client" />
/**
 * The contract the mobile app relies on: `createApi()` from @wepaid/core — the exact client the
 * Expo app ships — driving the real /api/auth and /api/v1 route handlers against a migrated
 * in-memory database, through the first-release flow (sign up, onboarding, add and list
 * expenses, Home). Requests go out the way React Native sends them: no Origin, no Sec-Fetch-*.
 * If a handler's shape drifts from the client's types or docs/api.md, this is where it shows.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
  process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";
  process.env.BETTER_AUTH_URL = "http://test.local";
});
vi.mock("server-only", () => ({}));

import { runMigrations } from "@/infrastructure/db/migrate";
import { createApi, memoryTokenStore, type Api, type ApiClientError } from "@wepaid/core/api/client";
import { CURRENCIES } from "@wepaid/core/domain/constants";

const BASE = "http://test.local";

type RouteModule = Record<string, (req: Request, ctx: { params: Promise<Record<string, string | string[]>> }) => Promise<Response> | Response>;
type Route = { pattern: RegExp; names: string[]; specificity: number; load: () => Promise<RouteModule> };

/** Every route file under src/app/api, matched the way Next does: static segments beat [param], [...catchAll] last. */
const routes: Route[] = Object.entries(import.meta.glob("/src/app/api/**/route.ts") as Record<string, () => Promise<RouteModule>>)
  .map(([file, load]) => {
    const segments = file.replace("/src/app", "").replace("/route.ts", "").split("/").filter(Boolean);
    const names: string[] = [];
    const parts = segments.map((s) => {
      const catchAll = s.match(/^\[\.\.\.(\w+)\]$/);
      if (catchAll) return names.push(catchAll[1]), "(.+)";
      const param = s.match(/^\[(\w+)\]$/);
      if (param) return names.push(param[1]), "([^/]+)";
      return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    });
    const specificity = segments.reduce((n, s) => n * 3 + (s.startsWith("[...") ? 0 : s.startsWith("[") ? 1 : 2), 0);
    return { pattern: new RegExp(`^/${parts.join("/")}$`), names, specificity, load };
  })
  .sort((a, b) => b.specificity - a.specificity);

/**
 * React Native's cookie jar: unless a request says `credentials: "omit"`, the phone keeps every
 * Set-Cookie and sends it back, with no Origin. Better Auth refuses a sign-in that carries a cookie
 * but no Origin, so a client that let cookies through would fail the second sign-in below.
 */
const cookieJar = new Map<string, string>();

/** What React Native's fetch does, served in-process by the matching route handler. */
const nativeFetch: typeof fetch = async (input, init) => {
  const useCookies = init?.credentials !== "omit";
  const headers = new Headers(init?.headers);
  if (useCookies && cookieJar.size) headers.set("cookie", [...cookieJar].map(([k, v]) => `${k}=${v}`).join("; "));
  const res = await route(new Request(input, { ...init, headers }));
  if (useCookies) {
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const [name, value] = pair.split("=");
      cookieJar.set(name.trim(), value ?? "");
    }
  }
  return res;
};

async function route(req: Request): Promise<Response> {
  const path = new URL(req.url).pathname;
  for (const route of routes) {
    const m = path.match(route.pattern);
    if (!m) continue;
    const handler = (await route.load())[req.method];
    if (!handler) return new Response(null, { status: 405 });
    const params = Object.fromEntries(route.names.map((n, i) => [n, n === "path" || n === "all" ? m[i + 1].split("/") : m[i + 1]]));
    return handler(req, { params: Promise.resolve(params) });
  }
  throw new Error(`no route for ${path}`);
}

const client = () => {
  const tokens = memoryTokenStore();
  return { api: createApi({ baseUrl: BASE, tokens, fetch: nativeFetch }), tokens };
};
const failure = (p: Promise<unknown>) => p.then(() => { throw new Error("expected the call to fail"); }, (e: ApiClientError) => e);

let asha: Api;
let ashaTokens: ReturnType<typeof memoryTokenStore>;
let inviteCode: string;
let carId: string;
let ashaMemberId: string;

beforeAll(async () => {
  // Load every route (and with it the whole server) up front, like the static imports in api.test.ts,
  // so the first test is not the one paying for it while other files start in parallel.
  await Promise.all(routes.map((r) => r.load()));
  await runMigrations();
  ({ api: asha, tokens: ashaTokens } = client());
}, 60_000);

describe("mobile v1 flow through @wepaid/core's client", () => {
  it("serves health and typed reference data without signing in", async () => {
    expect(await asha.health()).toMatchObject({ ok: true, database: true, schema: true, config: true });
    const meta = await asha.meta();
    expect(meta.apiVersion).toBe(1);
    expect(meta.currencies.map((c) => c.code)).toContain("INR");
    expect(meta.timeZones.map((z) => z.id)).toContain("Asia/Kolkata");
  });

  it("signs up with no Origin header, keeps the bearer token, and starts without a household", async () => {
    const { user } = await asha.auth.signUp({ name: "Asha", email: "asha@mobile.test", password: "password-123" });
    expect(user.email).toBe("asha@mobile.test");
    expect(await ashaTokens.get()).toContain(".");

    const me = await asha.me();
    expect(me.membership).toBeNull();
    expect(me.personal.currency).toBe("INR");
    expect(await failure(asha.summaries.dashboard())).toMatchObject({ status: 403, needsHousehold: true });
  });

  it("creates a household in the phone's time zone; /me is enough to route the app", async () => {
    const { household, member } = await asha.household.create({ name: "Mobile Home", currency: "INR", timeZone: "Asia/Kolkata" });
    expect(household.timeZone).toBe("Asia/Kolkata");
    expect(member.role).toBe("owner");
    inviteCode = household.inviteCode;
    ashaMemberId = member.id;

    const me = await asha.me();
    expect(me.membership?.household).toMatchObject({ id: household.id, currency: "INR", timeZone: "Asia/Kolkata" });
    expect(me.membership?.member.id).toBe(member.id);
    // Nothing recorded yet: any currency may be chosen.
    expect(await asha.household.allowedCurrencies()).toHaveLength(CURRENCIES.length);
  });

  it("adds an item and expenses, pages the list, and Home reflects them", async () => {
    carId = (await asha.items.create({ name: "Car", category: "vehicle", emoji: "🚗" })).id;
    expect((await asha.items.list()).map((i) => i.name)).toEqual(["Car"]);

    const invalid = await failure(asha.expenses.create({ itemId: carId, paidByMemberId: ashaMemberId, amount: "-5", date: "2026-09-21" }));
    expect(invalid).toMatchObject({ status: 400, code: "validation_error" });
    expect(invalid.fieldErrors.amount?.length).toBeGreaterThan(0);

    const fuel = await asha.expenses.create({ itemId: carId, paidByMemberId: ashaMemberId, amount: "1,500.50", date: "2026-09-21", label: "Fuel" });
    expect(fuel).toMatchObject({ amountMinor: 150050, date: "2026-09-21", label: "Fuel" });
    // POST returns the stored row only (ApiExpenseRow): the joined item and payer come with the list.
    expect(fuel).not.toHaveProperty("item");
    expect(fuel).not.toHaveProperty("paidBy");
    await asha.expenses.create({ itemId: carId, paidByMemberId: ashaMemberId, amount: "400", date: "2026-09-20", label: "Parking" });

    const first = await asha.expenses.list({ month: "2026-09", limit: 1 });
    expect(first.data.map((e) => e.amountMinor)).toEqual([150050]);
    expect(first.data[0].item.name).toBe("Car");
    expect(first.hasMore).toBe(true);
    const rest = await asha.expenses.list({ month: "2026-09", limit: 1, offset: 1 });
    expect(rest).toMatchObject({ hasMore: false, data: [{ amountMinor: 40000 }] });

    expect((await asha.expenses.labels()).byItem[carId]).toEqual(expect.arrayContaining(["Fuel", "Parking"]));

    const home = await asha.summaries.dashboard("2026-09");
    expect(home).toMatchObject({ currency: "INR", month: "2026-09", monthTotal: 190050, expenseCount: 2 });
    expect(home.topItems[0]).toMatchObject({ itemId: carId, total: 190050 });

    // Amounts exist now: only currencies with the same two decimals remain.
    const allowed = await asha.household.allowedCurrencies();
    expect(allowed).toContain("USD");
    expect(allowed).not.toContain("JPY");
  });

  it("lets a second phone join with a pasted code, then edit and delete", async () => {
    const { api: sam } = client();
    await sam.auth.signUp({ name: "Sam", email: "sam@mobile.test", password: "password-123" });
    const pasted = ` ${inviteCode.slice(0, 4).toLowerCase()}-${inviteCode.slice(4)} `;
    const { member } = await sam.household.join(pasted);
    expect(member.role).toBe("member");
    expect((await asha.household.members()).map((m) => m.displayName).sort()).toEqual(["Asha", "Sam"]);

    const [latest] = (await sam.expenses.list({ limit: 1 })).data;
    // GET one = the row plus who it was for (ApiExpenseDetail), not the list's joined shape.
    const detail = await sam.expenses.get(latest.id);
    expect(detail).toMatchObject({ id: latest.id, itemId: carId, amountMinor: latest.amountMinor, participantMemberIds: [] });
    expect(detail).not.toHaveProperty("item");
    const edited = await sam.expenses.update(latest.id, {
      itemId: carId,
      paidByMemberId: member.id,
      amount: "1000",
      date: "2026-09-21",
      label: "Fuel",
    });
    expect(edited).toMatchObject({ amountMinor: 100000, paidByMemberId: member.id });

    await sam.expenses.delete(latest.id);
    expect(await failure(asha.expenses.get(latest.id))).toMatchObject({ status: 404, code: "not_found" });
  });

  it("signs out: the stored token is cleared and the old one stops working", async () => {
    const token = await ashaTokens.get();
    await asha.auth.signOut();
    expect(await ashaTokens.get()).toBeNull();
    expect(await failure(asha.me())).toMatchObject({ status: 401, isUnauthenticated: true });

    // Replaying the old token (a copy the app failed to delete) does not work either.
    const { api: replay, tokens } = client();
    await tokens.set(token);
    expect(await failure(replay.me())).toMatchObject({ status: 401 });
  });

  it("signs back in after signing out, because it never keeps cookies", async () => {
    await asha.auth.signIn({ email: "asha@mobile.test", password: "password-123" });
    expect((await asha.me()).user.email).toBe("asha@mobile.test");
    await asha.auth.signOut();
    await asha.auth.signIn({ email: "asha@mobile.test", password: "password-123" });
    expect((await asha.me()).user.email).toBe("asha@mobile.test");
    expect(cookieJar.size).toBe(0);

    // The bug this guards against: a fetch that keeps cookies (React Native's default) is refused
    // the second time, because the replayed cookie arrives without an Origin.
    const plainSignIn = () =>
      nativeFetch(`${BASE}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "asha@mobile.test", password: "password-123" }),
      });
    expect((await plainSignIn()).status).toBe(200);
    const second = await plainSignIn();
    expect(second.status).toBe(403);
    expect(await second.json()).toMatchObject({ code: "MISSING_OR_NULL_ORIGIN" });
    cookieJar.clear();
  });

  it("deletes an account: a wrong confirmation is refused, then the token and the sign-in stop working", async () => {
    const { api: temp, tokens } = client();
    await temp.auth.signUp({ name: "Short Stay", email: "short-stay@mobile.test", password: "password-123" });
    expect(await failure(temp.deleteAccount("someone@else.test"))).toMatchObject({ status: 400 });
    await temp.deleteAccount("Short-Stay@mobile.test");
    expect(await failure(temp.me())).toMatchObject({ status: 401 });
    await tokens.set(null);
    expect(await failure(temp.auth.signIn({ email: "short-stay@mobile.test", password: "password-123" }))).toMatchObject({ status: 401 });
  });

  it("answers unknown API paths with the JSON error shape", async () => {
    const res = await nativeFetch(`${BASE}/api/v1/nope`, {});
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("not_found");
  });
});
