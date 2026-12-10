/**
 * Better Auth as configured for WePaid, through the real /api/auth route
 * handler and a real in-memory SQLite: bearer tokens, sign-out, rate limits,
 * the account rules enforced on Better Auth's own endpoints, and sign-in from
 * non-browser `fetch` clients.
 */
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
  process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";
  process.env.BETTER_AUTH_URL = "http://test.local";
  process.env.TRUSTED_ORIGINS = "capacitor://localhost";
  // Rate limiting is production-only by default; this file checks it.
  process.env.AUTH_RATE_LIMIT = "on";
});
vi.mock("server-only", () => ({}));

import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { auth } from "@/infrastructure/auth/better-auth";
import * as authRoute from "@/app/api/auth/[...all]/route";
import * as me from "@/app/api/v1/me/route";
import { createApi, memoryTokenStore, type ApiClientError } from "@wepaid/core/api/client";

const BASE = "http://test.local";
let ipSeq = 0;
/** Each test gets its own client IP, so rate-limit buckets don't leak between tests. */
const freshIp = () => `203.0.113.${++ipSeq}`;

/** POST to /api/auth/* through the Next.js route handler, the way a client would. */
async function authPost(path: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await authRoute.POST(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  return { status: res.status, headers: res.headers, body: json as Record<string, unknown> | null };
}

/** The `name=value` pairs of every Set-Cookie on a response, as a Cookie header. */
function cookieHeader(res: { headers: Headers }) {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !c.endsWith("="))
    .join("; ");
}

async function getMe(headers: Record<string, string>) {
  const res = await me.GET(new Request(`${BASE}/api/v1/me`, { headers }), { params: Promise.resolve({}) });
  return res.status;
}

beforeAll(async () => {
  await runMigrations();
  await auth.api.signUpEmail({ body: { name: "Asha", email: "asha@auth.test", password: "password-123" } });
});

describe("sessions and tokens (F-F1)", () => {
  it("keeps people signed in: a session in use, and its cookie, run for another year", async () => {
    const YEAR = 60 * 60 * 24 * 365;
    const signedIn = await auth.api.signInEmail({ body: { email: "asha@auth.test", password: "password-123" }, asResponse: true });
    expect(signedIn.headers.getSetCookie().find((c) => c.includes("session_token"))).toContain(`Max-Age=${YEAR}`);
    const token = decodeURIComponent(cookieHeader(signedIn).match(/better-auth\.session_token=([^;]+)/)![1]).split(".")[0];

    // Two days later the session is due for renewal (it renews at most once a day)…
    await db
      .update(schema.session)
      .set({ expiresAt: new Date(Date.now() + (YEAR - 2 * 86_400) * 1000) })
      .where(eq(schema.session.token, token));

    // …and asking for it, as the app shell does whenever the app opens, renews the session in the
    // database *and* sends the browser a cookie good for a fresh year. Pages that read the session on
    // the server can renew the row but not the cookie, which would then expire a year after sign-in.
    const res = await authRoute.GET(new Request(`${BASE}/api/auth/get-session`, { headers: { cookie: cookieHeader(signedIn) } }));
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().find((c) => c.includes("session_token"))).toContain(`Max-Age=${YEAR}`);
    const [row] = await db.select().from(schema.session).where(eq(schema.session.token, token));
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + (YEAR - 3600) * 1000);
  });

  it("issues a signed bearer token and accepts it", async () => {
    const res = await auth.api.signInEmail({ body: { email: "asha@auth.test", password: "password-123" }, asResponse: true });
    const token = res.headers.get("set-auth-token");
    expect(token).toBeTruthy();
    // `<session token>.<HMAC>` — the signed value of the session cookie, not the raw token.
    const [raw, signature] = token!.split(".");
    expect(raw).toMatch(/^[A-Za-z0-9]+$/);
    expect(signature).toBeTruthy();
    const cookieValue = cookieHeader(res).match(/better-auth\.session_token=([^;]+)/)?.[1];
    expect(decodeURIComponent(cookieValue!)).toBe(token);

    expect(await getMe({ authorization: `Bearer ${token}` })).toBe(200);
  });

  it("rejects a bearer token without its signature", async () => {
    const res = await auth.api.signInEmail({ body: { email: "asha@auth.test", password: "password-123" }, asResponse: true });
    const token = res.headers.get("set-auth-token")!;
    const raw = token.split(".")[0];
    expect(await getMe({ authorization: `Bearer ${raw}` })).toBe(401);
    expect(await auth.api.getSession({ headers: new Headers({ authorization: `Bearer ${raw}` }) })).toBeNull();
    // A tampered signature is rejected too.
    expect(await getMe({ authorization: `Bearer ${raw}.AAAA${token.split(".")[1]}` })).toBe(401);
  });

  it("stops accepting a cookie the moment its session signs out", async () => {
    const signedIn = await authPost("/sign-in/email", { email: "asha@auth.test", password: "password-123" }, { origin: BASE, "x-forwarded-for": freshIp() });
    expect(signedIn.status).toBe(200);
    const cookie = cookieHeader(signedIn);
    // No cached copy of the session rides along in a second cookie.
    expect(cookie).not.toContain("session_data");
    expect(await getMe({ cookie })).toBe(200);

    const out = await authPost("/sign-out", {}, { origin: BASE, cookie });
    expect(out.status).toBe(200);
    // Replaying the captured cookie straight away: already dead.
    expect(await getMe({ cookie })).toBe(401);
    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
  });

  it("signs out a bearer token too", async () => {
    const signedIn = await authPost("/sign-in/email", { email: "asha@auth.test", password: "password-123" }, { "x-forwarded-for": freshIp() });
    const token = signedIn.headers.get("set-auth-token")!;
    expect(await getMe({ authorization: `Bearer ${token}` })).toBe(200);
    expect((await authPost("/sign-out", {}, { authorization: `Bearer ${token}` })).status).toBe(200);
    expect(await getMe({ authorization: `Bearer ${token}` })).toBe(401);
  });

  it("rate-limits sign-in per client IP", async () => {
    const ip = freshIp();
    // Its own address, so the per-account limit (below) doesn't use up asha's attempts for later tests.
    const attempt = (from: string) => authPost("/sign-in/email", { email: "per-ip@auth.test", password: "wrong-password" }, { "x-forwarded-for": from });
    for (let i = 0; i < 10; i++) expect((await attempt(ip)).status).toBe(401);
    const blocked = await attempt(ip);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("x-retry-after"))).toBeGreaterThan(0);
    // Someone else is unaffected.
    expect((await attempt(freshIp())).status).toBe(401);
    // Counted in the database, not in this process — so it holds across serverless instances.
    const buckets = await db.select().from(schema.rateLimit);
    expect(buckets.find((b) => b.key === `${ip}|/sign-in/email`)?.count).toBe(10);
  });

  it("also limits sign-in per account, so changing the client IP doesn't buy more guesses", async () => {
    // A server reached directly trusts whatever X-Forwarded-For the client sends: a new "IP" every try.
    const attempt = () => authPost("/sign-in/email", { email: "Target@Auth.test", password: "wrong-password" }, { "x-forwarded-for": freshIp() });
    for (let i = 0; i < 20; i++) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body?.code).toBe("TOO_MANY_ATTEMPTS");
    // Keyed on the address case-insensitively; another account is unaffected.
    expect((await authPost("/sign-in/email", { email: "target@auth.test", password: "x-password" }, { "x-forwarded-for": freshIp() })).status).toBe(429);
    expect((await authPost("/sign-in/email", { email: "other@auth.test", password: "x-password" }, { "x-forwarded-for": freshIp() })).status).toBe(401);
  });

  it("does not serve endpoints the app never uses, such as verify-password", async () => {
    expect((await authPost("/verify-password", { password: "anything" }, { "x-forwarded-for": freshIp() })).status).toBe(404);
  });
});

describe("account rules on Better Auth's own endpoints (F-F2)", () => {
  const signUp = (body: Record<string, unknown>) => authPost("/sign-up/email", body, { "x-forwarded-for": freshIp() });

  it("rejects blank and over-long names on sign-up, and stores names trimmed", async () => {
    const blank = await signUp({ name: "   ", email: "blank@auth.test", password: "password-123" });
    expect(blank.status).toBe(400);
    expect(blank.body).toMatchObject({ code: "INVALID_NAME", message: "What should we call you?" });

    const long = await signUp({ name: "N".repeat(61), email: "long@auth.test", password: "password-123" });
    expect(long.status).toBe(400);
    expect(long.body).toMatchObject({ code: "INVALID_NAME", message: "Keep it under 60 characters" });

    const ok = await signUp({ name: "  Bina Rao  ", email: "bina@auth.test", password: "password-123" });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ user: { name: "Bina Rao" } });
  });

  it("rejects a password made of spaces on sign-up", async () => {
    const spaces = await signUp({ name: "Spacey", email: "spacey@auth.test", password: "        " });
    expect(spaces.status).toBe(400);
    expect(spaces.body).toMatchObject({ code: "INVALID_PASSWORD", message: "At least 8 characters, not counting spaces" });
    const padded = await signUp({ name: "Spacey", email: "spacey@auth.test", password: " a b c d e f g " });
    expect(padded.status).toBe(400);
    // A passphrase with spaces inside is fine.
    expect((await signUp({ name: "Spacey", email: "spacey@auth.test", password: "correct horse battery" })).status).toBe(200);
  });

  it("applies to server-side auth.api calls too", async () => {
    await expect(auth.api.signUpEmail({ body: { name: "", email: "direct@auth.test", password: "password-123" } })).rejects.toMatchObject({
      statusCode: 400,
      body: { code: "INVALID_NAME" },
    });
  });

  it("checks renames and trims them", async () => {
    const token = (await authPost("/sign-in/email", { email: "bina@auth.test", password: "password-123" }, { "x-forwarded-for": freshIp() })).headers.get(
      "set-auth-token",
    )!;
    const bearer = { authorization: `Bearer ${token}` };

    const long = await authPost("/update-user", { name: "M".repeat(50_000) }, bearer);
    expect(long.status).toBe(400);
    expect(long.body).toMatchObject({ code: "INVALID_NAME" });
    expect((await authPost("/update-user", { name: " " }, bearer)).status).toBe(400);

    // The image is only ever null or a short https:// URL.
    for (const image of ["javascript:alert(1)", "http://example.com/a.png", "x".repeat(10), `https://example.com/${"a".repeat(3000)}`]) {
      const bad = await authPost("/update-user", { image }, bearer);
      expect(bad.status).toBe(400);
      expect(bad.body).toMatchObject({ code: "INVALID_IMAGE" });
    }
    expect((await authPost("/update-user", { image: "https://example.com/me.png" }, bearer)).status).toBe(200);
    expect((await authPost("/update-user", { image: null }, bearer)).status).toBe(200);

    expect((await authPost("/update-user", { name: "  Bina R  " }, bearer)).status).toBe(200);
    const session = await auth.api.getSession({ headers: new Headers(bearer) });
    expect(session?.user.name).toBe("Bina R");
  });

  it("checks the new password on change-password, and revoking other sessions is immediate", async () => {
    const signIn = () => authPost("/sign-in/email", { email: "bina@auth.test", password: "password-123" }, { origin: BASE, "x-forwarded-for": freshIp() });
    const phone = cookieHeader(await signIn());
    const laptop = cookieHeader(await signIn());
    const change = (newPassword: string) =>
      authPost("/change-password", { currentPassword: "password-123", newPassword, revokeOtherSessions: true }, { origin: BASE, cookie: laptop });

    const spaces = await change("          ");
    expect(spaces.status).toBe(400);
    expect(spaces.body).toMatchObject({ code: "INVALID_PASSWORD" });
    expect(await getMe({ cookie: phone })).toBe(200);

    expect((await change("new-password-456")).status).toBe(200);
    // The other device is signed out at once, not after a cache expires.
    expect(await getMe({ cookie: phone })).toBe(401);
  });
});

describe("sign-in from fetch clients that aren't browsers (F-F3)", () => {
  /** Exactly what Node 24's fetch (undici) sends: `Sec-Fetch-Mode: cors`, but no Origin and no Sec-Fetch-Site. */
  const NODE_FETCH = { accept: "*/*", "accept-language": "*", "sec-fetch-mode": "cors", "user-agent": "node" };
  const credentials = { email: "asha@auth.test", password: "password-123" };

  it("lets a Node fetch sign in and sign up without an Origin", async () => {
    const signedIn = await authPost("/sign-in/email", credentials, { ...NODE_FETCH, "x-forwarded-for": freshIp() });
    expect(signedIn.status).toBe(200);
    const token = signedIn.headers.get("set-auth-token")!;
    expect(await getMe({ authorization: `Bearer ${token}` })).toBe(200);

    const signedUp = await authPost(
      "/sign-up/email",
      { name: "Script", email: "script@auth.test", password: "password-123" },
      { ...NODE_FETCH, "x-forwarded-for": freshIp() },
    );
    expect(signedUp.status).toBe(200);
    expect(signedUp.headers.get("set-auth-token")).toBeTruthy();
  });

  it("works through the documented createApi() client", async () => {
    // createApi() on Node: its fetch adds Sec-Fetch-Mode like undici does, and is served by the real route handlers.
    const ip = freshIp();
    const nodeFetch: typeof fetch = async (input, init) => {
      const req = new Request(input, init);
      const headers = new Headers(req.headers);
      for (const [k, v] of Object.entries({ ...NODE_FETCH, "x-forwarded-for": ip })) headers.set(k, v);
      const sent = new Request(req, { headers });
      const path = new URL(sent.url).pathname;
      if (path.startsWith("/api/auth/")) return sent.method === "GET" ? authRoute.GET(sent) : authRoute.POST(sent);
      if (path === "/api/v1/me") return me.GET(sent, { params: Promise.resolve({}) });
      throw new Error(`unrouted ${path}`);
    };
    const tokens = memoryTokenStore();
    const api = createApi({ baseUrl: BASE, tokens, fetch: nodeFetch });

    await expect(api.auth.signIn({ email: "asha@auth.test", password: "wrong-password" })).rejects.toMatchObject({
      status: 401,
      code: "INVALID_EMAIL_OR_PASSWORD",
    } satisfies Partial<ApiClientError>);
    await api.auth.signIn(credentials);
    expect(await tokens.get()).toContain(".");
    expect((await api.me()).user.email).toBe("asha@auth.test");
  });

  it("still refuses sign-in posted from another site's page", async () => {
    // fetch() from evil.example in a browser.
    const crossSite = await authPost("/sign-in/email", credentials, {
      origin: "https://evil.example",
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "cors",
      "sec-fetch-dest": "empty",
      "x-forwarded-for": freshIp(),
    });
    expect(crossSite.status).toBe(403);
    expect(crossSite.headers.get("set-auth-token")).toBeNull();

    // A hidden <form> on evil.example that posts to us (login CSRF).
    const formPost = await authPost("/sign-in/email", credentials, {
      origin: "https://evil.example",
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
      "x-forwarded-for": freshIp(),
    });
    expect(formPost.status).toBe(403);

    // Privacy-hidden origin ("null") from a browser.
    const nullOrigin = await authPost("/sign-in/email", credentials, {
      origin: "null",
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "cors",
      "x-forwarded-for": freshIp(),
    });
    expect(nullOrigin.status).toBe(403);
  });

  it("keeps the check for requests that carry cookies, and allows trusted browser origins", async () => {
    const withCookie = await authPost("/sign-in/email", credentials, { ...NODE_FETCH, cookie: "theme=dark", "x-forwarded-for": freshIp() });
    expect(withCookie.status).toBe(403);
    expect(withCookie.body).toMatchObject({ code: "MISSING_OR_NULL_ORIGIN" });

    const sameOrigin = await authPost("/sign-in/email", credentials, {
      origin: BASE,
      "sec-fetch-site": "same-origin",
      "sec-fetch-mode": "cors",
      "x-forwarded-for": freshIp(),
    });
    expect(sameOrigin.status).toBe(200);

    const capacitor = await authPost("/sign-in/email", credentials, {
      origin: "capacitor://localhost",
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "cors",
      "x-forwarded-for": freshIp(),
    });
    expect(capacitor.status).toBe(200);
  });

  it("answers CORS for trusted browser shells, so they can sign in and read the token", async () => {
    const preflight = await authRoute.OPTIONS(
      new Request(`${BASE}/api/auth/sign-in/email`, {
        method: "OPTIONS",
        headers: { origin: "capacitor://localhost", "access-control-request-method": "POST" },
      }),
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("capacitor://localhost");

    const signedIn = await authPost("/sign-in/email", credentials, {
      origin: "capacitor://localhost",
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "cors",
      "x-forwarded-for": freshIp(),
    });
    expect(signedIn.headers.get("access-control-allow-origin")).toBe("capacitor://localhost");
    expect(signedIn.headers.get("access-control-expose-headers")).toContain("set-auth-token");
    expect(signedIn.headers.get("set-auth-token")).toBeTruthy();

    // An untrusted site gets no CORS headers, so its page cannot read the answer.
    const evil = await authRoute.OPTIONS(
      new Request(`${BASE}/api/auth/sign-in/email`, { method: "OPTIONS", headers: { origin: "https://evil.example" } }),
    );
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();
  });
});
